<?php

namespace App\Policies;

use App\Models\CareRelationship;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can manage a patient's treatments (feature B, B7).
 *  - the patient : always (their own treatments)
 *  - a tutor     : only with an ACTIVE link + can_manage_treatments
 *  - anyone else : never
 *
 *  - 404 (denyAsNotFound) : the user cannot even see this patient -> reveal nothing
 *  - 403 (deny)           : the user can see the patient, but has no permission
 *
 * Used as: Gate::authorize('manage', [TreatmentSchedule::class, $patient])
 */
class TreatmentSchedulePolicy
{
    public function manage(User $user, User $patient): Response
    {
        if (! $user->canViewPatient($patient)) {
            return Response::denyAsNotFound();
        }

        return $user->canManagePatientData($patient, CareRelationship::PERM_MANAGE_TREATMENTS)
            ? Response::allow()
            : Response::deny("Vous n'avez pas la permission de gérer les traitements de ce patient.");
    }
}
