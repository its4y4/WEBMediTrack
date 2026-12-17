<?php

namespace App\Policies;

use App\Models\Alert;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can review an alert.
 * Found automatically by Laravel (AlertPolicy <-> Alert).
 */
class AlertPolicy
{
    /**
     * Only a supervisor ACTIVELY assigned to the patient.
     * (Patients and tutors can see alerts, but reviewing is the supervisor's role.)
     */
    public function review(User $user, Alert $alert): Response
    {
        if (! $user->canViewPatient($alert->patient)) {
            return Response::denyAsNotFound();
        }

        return $user->isSupervisor()
            ? Response::allow()
            : Response::deny('Seul un superviseur affecté peut examiner une alerte.');
    }
}
