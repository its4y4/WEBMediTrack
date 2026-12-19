<?php

namespace App\Policies;

use App\Models\CareRelationship;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Who can act on a patient-tutor link (feature B).
 *  - 404 (denyAsNotFound) : the user is not part of this link -> reveal nothing
 *  - the link's state (pending / active / revoked) is checked by CareLinkService (409)
 */
class CareRelationshipPolicy
{
    /**
     * Change the permissions: only the patient who owns the link.
     */
    public function updatePermissions(User $user, CareRelationship $link): Response
    {
        return $user->id === $link->patient_id
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * Accept or decline an invitation: only the invited tutor.
     */
    public function respond(User $user, CareRelationship $link): Response
    {
        return $user->id === $link->tutor_id
            ? Response::allow()
            : Response::denyAsNotFound();
    }

    /**
     * End the link: the patient (revoke) or the tutor (leave).
     */
    public function revoke(User $user, CareRelationship $link): Response
    {
        return $user->id === $link->patient_id || $user->id === $link->tutor_id
            ? Response::allow()
            : Response::denyAsNotFound();
    }
}
