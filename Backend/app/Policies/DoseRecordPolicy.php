<?php

namespace App\Policies;

use App\Models\CareRelationship;
use App\Models\DoseRecord;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can answer a dose ("Je l'ai prise" / "Je ne l'ai pas prise").
 * Found automatically by Laravel (DoseRecordPolicy <-> DoseRecord).
 */
class DoseRecordPolicy
{
    /**
     * The patient, or an active tutor with the "can_confirm_doses" permission.
     * Supervisors are read-only.
     */
    public function answer(User $user, DoseRecord $dose): Response
    {
        $patient = $dose->treatmentSchedule->medication->patient;

        if (! $user->canViewPatient($patient)) {
            return Response::denyAsNotFound();
        }

        return $user->canManagePatientData($patient, CareRelationship::PERM_CONFIRM_DOSES)
            ? Response::allow()
            : Response::deny("Vous n'avez pas la permission de confirmer les prises de ce patient.");
    }
}
