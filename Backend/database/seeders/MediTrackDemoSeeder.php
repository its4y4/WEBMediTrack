<?php

namespace Database\Seeders;

use App\Models\Alert;
use App\Models\CareRelationship;
use App\Models\DoseRecord;
use App\Models\Medication;
use App\Models\StockMovement;
use App\Models\SupervisorAssignment;
use App\Models\TreatmentSchedule;
use App\Models\User;
use App\Services\SeuilAutomatique;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * fictional demo data just for testing instead of using tinker and creating everything from scratch!!
 * Accounts (password for all: "password"):
 *   patient    fatima@meditrack.test
 *   patient    youssef@meditrack.test
 *   tutor      ahmed@meditrack.test
 *   supervisor salma@meditrack.test
 */
class MediTrackDemoSeeder extends Seeder
{
    public function run(): void
    {
        // ---------------------------------------------------------- 1. Users
        $fatima = User::create([
            'name' => 'Fatima Benali',
            'email' => 'fatima@meditrack.test',
            'password' => 'password',
            'role' => User::ROLE_PATIENT,
            'phone' => '0600000001',
        ]);

        $youssef = User::create([
            'name' => 'Youssef Amrani',
            'email' => 'youssef@meditrack.test',
            'password' => 'password',
            'role' => User::ROLE_PATIENT,
        ]);

        $ahmed = User::create([
            'name' => 'Ahmed Benali',
            'email' => 'ahmed@meditrack.test',
            'password' => 'password',
            'role' => User::ROLE_TUTOR,
        ]);

        $salma = User::create([
            'name' => 'Salma Idrissi',
            'email' => 'salma@meditrack.test',
            'password' => 'password',
            'role' => User::ROLE_SUPERVISOR,
        ]);

        // Demo accounts are already confirmed (otherwise they could not log in: AuthController::login)
        foreach ([$fatima, $youssef, $ahmed, $salma] as $compte) {
            $compte->markEmailAsVerified();
        }

        // ---------------------------------------------------------- 2. Links
        // Fatima invited Ahmed and he accepted: he can confirm her doses, enter her treatments
        // and add stock when she buys a new box (he cannot lower or correct it)
        $link = CareRelationship::create([
            'patient_id' => $fatima->id,
            'tutor_id' => $ahmed->id,
            'can_confirm_doses' => true,
            'can_manage_treatments' => true,
            'can_manage_stock' => true,
        ]);
        $link->status = CareRelationship::STATUS_ACTIVE;
        $link->authorized_at = now()->subDays(10);
        $link->save();

        // Youssef invited Ahmed, who has NOT answered yet: the link stays "pending" (no access)
        CareRelationship::create([
            'patient_id' => $youssef->id,
            'tutor_id' => $ahmed->id,
        ]);

        // Salma supervises both patients
        SupervisorAssignment::create(['supervisor_id' => $salma->id, 'patient_id' => $fatima->id]);
        SupervisorAssignment::create(['supervisor_id' => $salma->id, 'patient_id' => $youssef->id]);

        // ---------------------------------------------------------- 3. Medications + initial stock
        $metformine = $this->createMedication($fatima, [
            'name' => 'Metformine', 'form' => 'comprime', 'dosage' => '500 mg',
            'stock_unit' => 'comprimé', 'minimum_threshold' => 10,
        ], 30);

        $amlodipine = $this->createMedication($fatima, [
            'name' => 'Amlodipine', 'form' => 'comprime', 'dosage' => '5 mg',
            'stock_unit' => 'comprimé', 'minimum_threshold' => 8,
        ], 10);

        $levothyrox = $this->createMedication($youssef, [
            'name' => 'Lévothyroxine', 'form' => 'comprime', 'dosage' => '50 µg',
            'stock_unit' => 'comprimé', 'minimum_threshold' => 5,
        ], 25);

        // ---------------------------------------------------------- 4. Treatment schedules + times
        $metSchedule = $this->createSchedule($metformine, $fatima, ['08:00:00', '20:00:00'], 'Pendant le repas');
        $amloSchedule = $this->createSchedule($amlodipine, $fatima, ['08:00:00'], null);
        $levoSchedule = $this->createSchedule($levothyrox, $youssef, ['07:00:00'], 'À jeun, avec un verre d\'eau');

        // ---------------------------------------------------------- 5. Doses: last 3 days + today
        // By default a past dose is "taken" and a future dose stays "pending".
        // Exceptions are written as "days ago|time" => outcome.
        $this->generateDoses($metSchedule, $fatima, 3, ['2|20:00:00' => DoseRecord::STATUS_MISSED]);
        $this->generateDoses($amloSchedule, $fatima, 3, ['1|08:00:00' => DoseRecord::STATUS_SKIPPED]);
        $this->generateDoses($levoSchedule, $youssef, 3, ['1|07:00:00' => 'late']);

        // Metformine uses the AUTOMATIC threshold: "warn me 7 days before I run out"
        // (computed from its treatment; the alerts below then use this threshold)
        $metformine = $metformine->fresh();
        $metformine->threshold_mode = Medication::THRESHOLD_AUTO;
        $metformine->alert_days = 7;
        $metformine->minimum_threshold = ceil(app(SeuilAutomatique::class)->besoin($metformine, 7));
        $metformine->save();

        // ---------------------------------------------------------- 6. Low-stock alerts
        foreach ([$metformine, $amlodipine, $levothyrox] as $medication) {
            // Reload from the database: the doses above updated current_stock
            // through another copy of this medication
            $medication = $medication->fresh();

            if ($medication->isLowStock()) {
                Alert::create([
                    'patient_id' => $medication->patient_id,
                    'medication_id' => $medication->id,
                    'type' => Alert::TYPE_LOW_STOCK,
                    'severity' => Alert::SEVERITY_WARNING,
                    'message' => sprintf(
                        'Stock bas : %s %s (%s %s restants, seuil %s).',
                        $medication->name,
                        $medication->dosage,
                        (float) $medication->current_stock,
                        $medication->stock_unit,
                        (float) $medication->minimum_threshold
                    ),
                ]);
            }
        }
    }

    // ================================================================== helpers

    /**
     * Create a medication for a patient, with its "initial" stock movement.
     */
    private function createMedication(User $patient, array $data, float $initialQuantity): Medication
    {
        $medication = $patient->medications()->make($data); // fills patient_id
        $medication->created_by = $patient->id;
        $medication->save();

        $this->addStockMovement(
            $medication,
            StockMovement::TYPE_INITIAL,
            $initialQuantity,
            null,
            $patient,
            now()->subDays(4)->setTime(9, 0),
            'Boîte initiale'
        );

        return $medication;
    }

    /**
     * Create a daily schedule (started 3 days ago) with its intake times.
     */
    private function createSchedule(Medication $medication, User $creator, array $times, ?string $instructions): TreatmentSchedule
    {
        $schedule = $medication->treatmentSchedules()->make([
            'start_date' => today()->subDays(3),
            'quantity_per_dose' => 1,
            'interval_days' => 1,
            'instructions' => $instructions,
        ]);
        $schedule->created_by = $creator->id;
        $schedule->save();

        foreach ($times as $time) {
            $schedule->scheduleTimes()->create(['intake_time' => $time]);
        }

        return $schedule;
    }

    /**
     * Create one dose per intake time per day, from $daysBack days ago until today.
     * Simplified for demo data: the real generation (Step 7) will also respect
     * interval_days and end_date.
     */
    private function generateDoses(TreatmentSchedule $schedule, User $patient, int $daysBack, array $exceptions): void
    {
        $medication = $schedule->medication;

        for ($daysAgo = $daysBack; $daysAgo >= 0; $daysAgo--) {
            $day = today()->subDays($daysAgo)->toDateString();

            foreach ($schedule->scheduleTimes as $time) {
                $scheduledAt = Carbon::parse($day . ' ' . $time->intake_time);

                $dose = $schedule->doseRecords()->create([
                    'scheduled_at' => $scheduledAt,
                    'planned_quantity' => $schedule->quantity_per_dose,
                ]);

                // A dose in the future stays "pending"
                if ($scheduledAt->isFuture()) {
                    continue;
                }

                $outcome = $exceptions[$daysAgo . '|' . $time->intake_time] ?? DoseRecord::STATUS_TAKEN;

                if ($outcome === DoseRecord::STATUS_MISSED) {
                    // No answer: reminders were sent, then the tutor was notified
                    $dose->status = DoseRecord::STATUS_MISSED;
                    $dose->reminder_sent_at = $scheduledAt;
                    $dose->follow_up_sent_at = $scheduledAt->copy()->addMinutes(15);
                    $dose->tutor_notified_at = $scheduledAt->copy()->addMinutes(45);
                    $dose->save();

                    Alert::create([
                        'patient_id' => $patient->id,
                        'medication_id' => $medication->id,
                        'dose_record_id' => $dose->id,
                        'type' => Alert::TYPE_MISSED_DOSE,
                        'severity' => Alert::SEVERITY_WARNING,
                        'message' => sprintf(
                            'Prise de %s sans confirmation : %s %s.',
                            $scheduledAt->format('d/m H:i'),
                            $medication->name,
                            $medication->dosage
                        ),
                    ]);
                    continue;
                }

                if ($outcome === DoseRecord::STATUS_SKIPPED) {
                    // The patient declared they did not take it: no stock change
                    $dose->status = DoseRecord::STATUS_SKIPPED;
                    $dose->confirmed_at = $scheduledAt->copy()->addMinutes(10);
                    $dose->confirmed_by = $patient->id;
                    $dose->save();
                    continue;
                }

                // "taken" (or "late" = taken 50 minutes after the planned time)
                $delay = $outcome === 'late' ? 50 : 5;
                $dose->status = DoseRecord::STATUS_TAKEN;
                $dose->confirmed_at = $scheduledAt->copy()->addMinutes($delay);
                $dose->confirmed_by = $patient->id;
                $dose->save();

                $this->addStockMovement(
                    $medication,
                    StockMovement::TYPE_INTAKE,
                    -1 * (float) $dose->planned_quantity,
                    $dose,
                    $patient,
                    $dose->confirmed_at
                );
            }
        }
    }

    /**
     * Record a stock movement AND update current_stock together
     * (the rule from table 4: they always change at the same time).
     */
    private function addStockMovement(
        Medication $medication,
        string $type,
        float $quantityChange,
        ?DoseRecord $dose,
        ?User $createdBy,
        Carbon $movedAt,
        ?string $note = null
    ): void {
        $movement = new StockMovement([
            'type' => $type,
            'quantity_change' => $quantityChange,
            'moved_at' => $movedAt,
            'note' => $note,
        ]);
        $movement->medication_id = $medication->id;
        $movement->dose_record_id = $dose?->id;
        $movement->created_by = $createdBy?->id;
        $movement->save();

        $medication->current_stock = (float) $medication->current_stock + $quantityChange;
        $medication->save();
    }
}