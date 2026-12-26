<?php

namespace App\Services;

use App\Models\DoseRecord;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Records the answer to a planned dose: "taken" (Je l'ai prise) or "skipped" (Je ne l'ai pas prise).
 * ONE place for these rules, used by:
 *   - the app (patient or tutor)       -> DoseController::store      (source "app")
 *   - the buttons of a push notification -> PushActionController     (source "push")
 *
 * IMPORTANT: the caller must check the permission first (DoseRecordPolicy "answer").
 * This service only applies the business rules.
 */
class DoseAnswerService
{
    public function __construct(
        private StockService $stock,
        private AlertService $alerts,
    ) {
    }

    /**
     * @param  DoseRecord  $dose  loaded with treatmentSchedule.medication
     * @param  string  $status  DoseRecord::STATUS_TAKEN or DoseRecord::STATUS_SKIPPED
     * @param  User  $by  who answers (patient or tutor)
     * @param  string  $source  "app" or "push" (kept in the activity journal)
     */
    public function answer(DoseRecord $dose, string $status, User $by, string $source = 'app'): DoseRecord
    {
        $medicament = $dose->treatmentSchedule->medication;

        return DB::transaction(function () use ($dose, $status, $by, $source, $medicament) {
            // Lock the dose: a double click (or patient + tutor at the same second) waits here
            $prise = DoseRecord::whereKey($dose->id)->lockForUpdate()->firstOrFail();

            // Same answer twice: nothing to do (and above all, no second stock deduction)
            if ($prise->status === $status) {
                return $prise;
            }

            $maintenant = now();
            $ancienStatut = $prise->status;

            if ($ancienStatut === DoseRecord::STATUS_MISSED) {
                // A dose without answer can still be confirmed later the same day
                abort_unless(
                    $prise->scheduled_at->isSameDay($maintenant),
                    409,
                    'Cette prise date d’un jour précédent et ne peut plus être modifiée.'
                );
            } else {
                abort_unless($ancienStatut === DoseRecord::STATUS_PENDING, 409, 'Cette prise est déjà enregistrée.');
            }

            // A dose can only be answered once its scheduled time has arrived:
            // "taken" AND "skipped" are both refused before that (app and push buttons alike).
            abort_if(
                $prise->scheduled_at->greaterThan($maintenant),
                409,
                sprintf(
                    'Cette prise est prévue à %s. Vous pourrez y répondre à partir de cette heure.',
                    $prise->scheduled_at->format('H:i')
                )
            );

            $prise->status = $status;
            $prise->confirmed_at = $maintenant;
            $prise->confirmed_by = $by->id;
            $prise->save();

            if ($status === DoseRecord::STATUS_TAKEN) {
                // The dose is ALWAYS recorded, even if the recorded stock is too low:
                // a correct history matters more than the stock number (it may become negative = "to correct").
                $this->stock->addMovement(
                    $medicament,
                    StockMovement::TYPE_INTAKE,
                    -1 * (float) $prise->planned_quantity,
                    $by,
                    $prise
                );
            }

            if ($ancienStatut === DoseRecord::STATUS_MISSED) {
                $this->alerts->resolveMissedDose($prise->id);
            }

            ActivityLogger::log(
                $by,
                $medicament->patient_id,
                $status === DoseRecord::STATUS_TAKEN ? 'dose.taken' : 'dose.skipped',
                $prise,
                sprintf(
                    '%s %s — prise de %s %s',
                    $medicament->name,
                    $medicament->dosage ?? '',
                    $prise->scheduled_at->format('d/m H:i'),
                    $status === DoseRecord::STATUS_TAKEN ? 'confirmée' : 'signalée comme non prise'
                ),
                ['previous_status' => $ancienStatut, 'status' => $status, 'source' => $source]
            );

            return $prise;
        }, 3);
    }
}
