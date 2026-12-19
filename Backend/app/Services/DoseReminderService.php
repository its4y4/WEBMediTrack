<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\CareRelationship;
use App\Models\DoseRecord;
use App\Models\SupervisorAssignment;
use App\Notifications\DoseNotAnsweredNotification;
use App\Notifications\DoseReminderNotification;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * The reminder engine (sequence diagram "Envoyer les rappels et notifier le tuteur").
 * For each PENDING dose of today:
 *   1. planned time reached           -> reminder to the patient
 *   2. no answer D1 after the reminder -> follow-up reminder
 *   3. no answer D1 + D2 after the planned time -> "missed" (Sans réponse),
 *      "Prise non confirmée" alert, tutors + supervisors notified
 * Run every minute by the command meditrack:process-doses.
 */
class DoseReminderService
{
    public function __construct(private AlertService $alerts)
    {
    }

    /**
     * @return array{reminders: int, follow_ups: int, missed: int, closed_previous_days: int}
     */
    public function process(Carbon $now): array
    {
        $followUpAfter = (int) config('meditrack.reminders.follow_up_after_minutes', 15);
        $missedAfter = $followUpAfter + (int) config('meditrack.reminders.missed_after_follow_up_minutes', 30);

        $startOfToday = $now->copy()->startOfDay();
        $missedLimit = $now->copy()->subMinutes($missedAfter);

        $result = ['reminders' => 0, 'follow_ups' => 0, 'missed' => 0, 'closed_previous_days' => 0];

        // 0. Pending doses of PREVIOUS days (e.g. the server was off): closed as "missed"
        //    WITHOUT notifications, so nobody receives a flood of old reminders.
        foreach ($this->pending()->where('scheduled_at', '<', $startOfToday)->pluck('id') as $id) {
            $result['closed_previous_days'] += (int) $this->update($id, function (DoseRecord $dose) use ($now) {
                $dose->status = DoseRecord::STATUS_MISSED;
                $dose->save();
            });
        }

        // 3. No answer D1 + D2 after the planned time -> "Sans réponse"
        foreach ($this->pending()->whereBetween('scheduled_at', [$startOfToday, $missedLimit])->pluck('id') as $id) {
            $result['missed'] += (int) $this->update($id, fn (DoseRecord $dose) => $this->markMissed($dose, $now));
        }

        // 2. Reminder sent D1 ago and still no answer -> follow-up reminder
        $followUpLimit = $now->copy()->subMinutes($followUpAfter);
        $followUps = $this->pending()
            ->where('scheduled_at', '>=', $startOfToday)
            ->whereNotNull('reminder_sent_at')
            ->whereNull('follow_up_sent_at')
            ->where('reminder_sent_at', '<=', $followUpLimit)
            ->pluck('id');

        foreach ($followUps as $id) {
            $result['follow_ups'] += (int) $this->update($id, function (DoseRecord $dose) use ($now) {
                $dose->follow_up_sent_at = $now;
                $dose->save();
                $this->patientOf($dose)->notify(
                    new DoseReminderNotification($dose, DoseReminderNotification::KIND_FOLLOW_UP)
                );
            });
        }

        // 1. Planned time reached, no reminder yet -> reminder
        $reminders = $this->pending()
            ->whereNull('reminder_sent_at')
            ->where('scheduled_at', '>', $missedLimit)
            ->where('scheduled_at', '>=', $startOfToday)
            ->where('scheduled_at', '<=', $now)
            ->pluck('id');

        foreach ($reminders as $id) {
            $result['reminders'] += (int) $this->update($id, function (DoseRecord $dose) use ($now) {
                $dose->reminder_sent_at = $now;
                $dose->save();
                $this->patientOf($dose)->notify(new DoseReminderNotification($dose));
            });
        }

        return $result;
    }

    /**
     * Pending doses of active medications of active patients.
     */
    private function pending(): Builder
    {
        return DoseRecord::query()
            ->where('status', DoseRecord::STATUS_PENDING)
            ->whereHas('treatmentSchedule.medication', function (Builder $medication) {
                $medication->where('status', 'active')
                    ->whereHas('patient', fn (Builder $patient) => $patient->where('account_status', 'active'));
            });
    }

    /**
     * Lock the dose, check it is STILL pending (the patient may have answered meanwhile),
     * then apply the change. Returns true if the change was applied.
     */
    private function update(int $doseId, callable $change): bool
    {
        return DB::transaction(function () use ($doseId, $change) {
            $dose = DoseRecord::whereKey($doseId)->lockForUpdate()->first();

            if ($dose === null || $dose->status !== DoseRecord::STATUS_PENDING) {
                return false; // already answered: nothing to do
            }

            $dose->load('treatmentSchedule.medication.patient');
            $change($dose);

            return true;
        }, 3);
    }

    /**
     * No answer after D1 + D2: "missed", alert, and everyone concerned is notified.
     */
    private function markMissed(DoseRecord $dose, Carbon $now): void
    {
        $medication = $dose->treatmentSchedule->medication;
        $patient = $medication->patient;

        $dose->status = DoseRecord::STATUS_MISSED;
        $dose->tutor_notified_at = $now;
        $dose->save();

        // One "Prise non confirmée" alert per dose (unique rule dose + type)
        $alert = Alert::firstOrCreate(
            ['dose_record_id' => $dose->id, 'type' => Alert::TYPE_MISSED_DOSE],
            [
                'patient_id' => $patient->id,
                'medication_id' => $medication->id,
                'severity' => Alert::SEVERITY_WARNING,
                'message' => sprintf(
                    'Prise de %s sans confirmation : %s %s.',
                    $dose->scheduled_at->format('d/m H:i'),
                    $medication->name,
                    $medication->dosage ?? ''
                ),
            ]
        );

        // The patient: can still answer today
        $patient->notify(new DoseNotAnsweredNotification($dose, DoseNotAnsweredNotification::AUDIENCE_PATIENT));

        // Active tutors: buttons only with "can_confirm_doses"
        CareRelationship::with('tutor')
            ->where('patient_id', $patient->id)
            ->where('status', CareRelationship::STATUS_ACTIVE)
            ->get()
            ->each(fn (CareRelationship $link) => $link->tutor?->notify(new DoseNotAnsweredNotification(
                $dose,
                DoseNotAnsweredNotification::AUDIENCE_TUTOR,
                canAnswer: (bool) $link->can_confirm_doses,
            )));

        // Actively assigned supervisors: view the alert
        SupervisorAssignment::with('supervisor')
            ->where('patient_id', $patient->id)
            ->where('status', SupervisorAssignment::STATUS_ACTIVE)
            ->get()
            ->each(fn (SupervisorAssignment $assignment) => $assignment->supervisor?->notify(new DoseNotAnsweredNotification(
                $dose,
                DoseNotAnsweredNotification::AUDIENCE_SUPERVISOR,
                alertId: $alert->id,
            )));

        ActivityLogger::log(
            null, // done by the system
            $patient->id,
            'dose.missed',
            $dose,
            sprintf('%s %s — prise de %s sans réponse', $medication->name, $medication->dosage ?? '', $dose->scheduled_at->format('d/m H:i'))
        );
    }

    private function patientOf(DoseRecord $dose)
    {
        return $dose->treatmentSchedule->medication->patient;
    }
}
