<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\CareRelationship;
use App\Models\Medication;
use App\Models\SupervisorAssignment;
use App\Notifications\LowStockNotification;

/**
 * Creates and resolves alerts automatically.
 * Alerts describe a situation to follow up; they are never a medical judgment.
 */
class AlertService
{
    /**
     * Keep the "low stock" alert of a medication in line with its current stock:
     *  - stock at or below the threshold and no open alert -> create one
     *  - stock back above the threshold -> resolve the open alert
     */
    /**
     * $resolutionNote: written on the alert if this call resolves it
     * (e.g. "Stock réapprovisionné par Ahmed Benali"), so the supervisor sees why it closed.
     */
    public function syncLowStock(Medication $medication, ?string $resolutionNote = null): void
    {
        $openAlert = Alert::where('medication_id', $medication->id)
            ->where('type', Alert::TYPE_LOW_STOCK)
            ->whereIn('status', [Alert::STATUS_NEW, Alert::STATUS_REVIEWED])
            ->first();

        if ($medication->isActive() && $medication->isLowStock()) {
            $severity = (float) $medication->current_stock <= 0
                ? Alert::SEVERITY_CRITICAL
                : Alert::SEVERITY_WARNING;
            $message = $this->lowStockMessage($medication);

            if ($openAlert === null) {
                $alert = Alert::create([
                    'patient_id' => $medication->patient_id,
                    'medication_id' => $medication->id,
                    'type' => Alert::TYPE_LOW_STOCK,
                    'severity' => $severity,
                    'message' => $message,
                ]);
                $this->notifyLowStock($medication, $alert); // once, when the alert appears
            } elseif ($openAlert->severity !== $severity || $openAlert->message !== $message) {
                // Same open alert, updated to the current situation (e.g. "low" became "empty")
                $devientEpuise = $severity === Alert::SEVERITY_CRITICAL && $openAlert->severity !== Alert::SEVERITY_CRITICAL;
                $openAlert->severity = $severity;
                $openAlert->message = $message;
                $openAlert->save();

                if ($devientEpuise) {
                    $this->notifyLowStock($medication, $openAlert); // once more: the stock ran out
                }
            }

            return;
        }

        if ($openAlert !== null) {
            if ($resolutionNote !== null) {
                $openAlert->review_comment = $resolutionNote;
            }
            $this->resolve($openAlert);
        }
    }

    /**
     * Tell the patient, their active tutors and assigned supervisors.
     * A notification failure (e.g. push service down) must never break the stock
     * change that triggered it: the alert itself is already saved.
     */
    private function notifyLowStock(Medication $medication, Alert $alert): void
    {
        try {
            $medication->loadMissing('patient');
            $patient = $medication->patient;
            if ($patient === null) {
                return;
            }

            $patient->notify(new LowStockNotification($medication, $alert, LowStockNotification::AUDIENCE_PATIENT));

            CareRelationship::with('tutor')
                ->where('patient_id', $patient->id)
                ->where('status', CareRelationship::STATUS_ACTIVE)
                ->get()
                ->each(fn (CareRelationship $link) => $link->tutor?->notify(
                    new LowStockNotification($medication, $alert, LowStockNotification::AUDIENCE_TUTOR)
                ));

            SupervisorAssignment::with('supervisor')
                ->where('patient_id', $patient->id)
                ->where('status', SupervisorAssignment::STATUS_ACTIVE)
                ->get()
                ->each(fn (SupervisorAssignment $assignment) => $assignment->supervisor?->notify(
                    new LowStockNotification($medication, $alert, LowStockNotification::AUDIENCE_SUPERVISOR)
                ));
        } catch (\Throwable $erreur) {
            report($erreur);
        }
    }

    /**
     * Resolve the open "missed dose" alert of a dose (e.g. the patient confirmed it later).
     */
    public function resolveMissedDose(int $doseRecordId): void
    {
        Alert::where('dose_record_id', $doseRecordId)
            ->where('type', Alert::TYPE_MISSED_DOSE)
            ->whereIn('status', [Alert::STATUS_NEW, Alert::STATUS_REVIEWED])
            ->get()
            ->each(fn (Alert $alert) => $this->resolve($alert));
    }

    private function resolve(Alert $alert): void
    {
        $alert->status = Alert::STATUS_RESOLVED;
        $alert->resolved_at = now();
        $alert->save();
    }

    private function lowStockMessage(Medication $medication): string
    {
        $stock = (float) $medication->current_stock;
        $name = trim($medication->name . ' ' . ($medication->dosage ?? ''));

        if ($stock <= 0) {
            return "Stock épuisé ou à corriger : {$name}.";
        }

        return sprintf(
            'Stock bas : %s (%s %s restant(s), seuil %s).',
            $name,
            $stock + 0,
            $medication->stock_unit,
            (float) $medication->minimum_threshold + 0
        );
    }
}
