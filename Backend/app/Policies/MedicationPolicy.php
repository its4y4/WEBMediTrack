<?php

namespace App\Policies;

use App\Models\CareRelationship;
use App\Models\Medication;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * for who can do what w medications
 *  - 404 (denyAsNotFound) : the user cannot even see this patient -> reveal nothing
 *  - 403 (deny)           : the user can see, but is not allowed to change
 */

class MedicationPolicy
{
    /*** list the medications of $patient */
    public function viewAny(User $user, User $patient): Response
    {
        return $user->canViewPatient($patient)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /*** see one medication*/
    public function view(User $user, Medication $medication): Response
    {
        return $user->canViewPatient($medication->patient)
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Add a medication for $patient
     */
    public function create(User $user, User $patient): Response
    {
        return $this->manage($user, $patient);
    }

    /**
     * Edit a medication
     */
    public function update(User $user, Medication $medication): Response
    {
        return $this->manage($user, $medication->patient);
    }

    /**
     * Deactivate a medication (the "Retirer" button)
     */
    public function deactivate(User $user, Medication $medication): Response
    {
        return $this->manage($user, $medication->patient);
    }

    /**
     * Add a box (refill only): the patient, or a tutor with "can_manage_stock"
     * or "can_manage_medications" (which includes it).
     */
    public function manageStock(User $user, Medication $medication): Response
    {
        if (! $user->canViewPatient($medication->patient)) {
            return Response::denyAsNotFound();
        }

        // "Gérer les médicaments" includes adding stock (see CareRelationship::booted)
        return $user->canManagePatientData($medication->patient, CareRelationship::PERM_MANAGE_STOCK)
            || $user->canManagePatientData($medication->patient, CareRelationship::PERM_MANAGE_MEDICATIONS)
            ? Response::allow()
            : Response::deny("Vous n'avez pas la permission de modifier le stock de ce patient.");
    }

    /**
     * Shared rule for every change: the patient, or a tutor with "can_manage_medications".
     */
    private function manage(User $user, User $patient): Response
    {
        if (! $user->canViewPatient($patient)) {
            return Response::denyAsNotFound();
        }

        return $user->canManagePatientData($patient, CareRelationship::PERM_MANAGE_MEDICATIONS)
            ? Response::allow()
            : Response::deny("Vous n'avez pas la permission de modifier les médicaments de ce patient.");
    }
}