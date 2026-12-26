<?php

namespace App\Services;

use App\Models\CareRelationship;
use App\Models\User;
use App\Notifications\CareLinkNotification;
use App\Notifications\TutorInvitationMail;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * All changes to a patient-tutor link (feature B), in one place.
 * Each change: transaction + row lock, then a journal line, then a notification.
 *
 * Permissions: the 4 permissions shown to the patient, all off by default.
 * can_manage_stock only lets a tutor ADD stock (refill): lowering or correcting it stays with the patient.
 * Nothing outside this list can be granted, so a tutor never has a permission the patient cannot see.
 */
class CareLinkService
{
    public const VISIBLE_PERMISSIONS = [
        CareRelationship::PERM_CONFIRM_DOSES,
        CareRelationship::PERM_MANAGE_MEDICATIONS,
        CareRelationship::PERM_MANAGE_TREATMENTS,
        CareRelationship::PERM_MANAGE_STOCK,
    ];

    /**
     * The patient invites a tutor by email -> a "pending" link.
     * A link revoked earlier is reused (one row per pair), with the new permissions.
     */
    public function invite(User $patient, string $email, array $permissions): CareRelationship
    {
        $tutor = User::where('email', $email)
            ->where('role', User::ROLE_TUTOR)
            ->where('account_status', User::STATUS_ACTIVE)
            ->first();

        if ($tutor === null) {
            throw ValidationException::withMessages([
                'email' => ['Aucun compte tuteur trouvé avec cet e-mail.'],
            ]);
        }

        $link = DB::transaction(function () use ($patient, $tutor, $permissions) {
            $link = CareRelationship::where('patient_id', $patient->id)
                ->where('tutor_id', $tutor->id)
                ->lockForUpdate()
                ->first();

            abort_if(
                $link !== null && $link->status !== CareRelationship::STATUS_REVOKED,
                409,
                $link?->isActive()
                    ? 'Cette personne vous accompagne déjà.'
                    : 'Une invitation est déjà en attente pour cette personne.'
            );

            $reinvited = $link !== null;
            $link ??= new CareRelationship(['patient_id' => $patient->id, 'tutor_id' => $tutor->id]);

            $link->fill($this->normalizePermissions($permissions));
            $link->status = CareRelationship::STATUS_PENDING;
            $link->authorized_at = null;
            $link->revoked_at = null;
            $link->save();

            ActivityLogger::log(
                $patient,
                $patient->id,
                'care_link.invited',
                $link,
                'Invitation envoyée à ' . $tutor->name,
                ['tutor_id' => $tutor->id, 'reinvited' => $reinvited, 'permissions' => $this->visiblePermissionsOf($link)]
            );

            return $link;
        });

        $tutor->notify(new CareLinkNotification($link, CareLinkNotification::EVENT_INVITED));

        // Also by email, so the tutor knows even without opening the app (never blocks the invitation)
        EnvoiEmail::envoyer($tutor, new TutorInvitationMail($link, $patient->name));

        return $link;
    }

    /**
     * The patient changes the permissions of a pending or active link.
     */
    public function updatePermissions(CareRelationship $link, array $permissions, User $patient): CareRelationship
    {
        return DB::transaction(function () use ($link, $permissions, $patient) {
            $link = CareRelationship::lockForUpdate()->findOrFail($link->id);

            abort_if($link->status === CareRelationship::STATUS_REVOKED, 409, 'Ce lien est terminé : invitez de nouveau cette personne.');

            $before = $this->visiblePermissionsOf($link);
            $link->fill($this->normalizePermissions($permissions));
            $after = $this->visiblePermissionsOf($link);

            if (! $link->isDirty()) {
                return $link; // nothing changed: no journal line
            }

            $link->save();

            ActivityLogger::log(
                $patient,
                $link->patient_id,
                'care_link.permissions_updated',
                $link,
                'Autorisations modifiées pour ' . $link->tutor->name,
                ['before' => $before, 'after' => $after]
            );

            return $link;
        });
    }

    /**
     * The tutor accepts a pending invitation -> "active".
     */
    public function accept(CareRelationship $link, User $tutor): CareRelationship
    {
        $link = DB::transaction(function () use ($link, $tutor) {
            $link = CareRelationship::lockForUpdate()->findOrFail($link->id);

            if ($link->isActive()) {
                return $link; // same answer twice: nothing to do
            }

            abort_unless($link->status === CareRelationship::STATUS_PENDING, 409, 'Cette invitation n’est plus valable.');

            $link->status = CareRelationship::STATUS_ACTIVE;
            $link->authorized_at = now();
            $link->save();

            ActivityLogger::log($tutor, $link->patient_id, 'care_link.accepted', $link, $tutor->name . ' a accepté l’invitation');

            return $link;
        });

        if ($link->wasChanged('status')) {
            $link->patient->notify(new CareLinkNotification($link, CareLinkNotification::EVENT_ACCEPTED));
        }

        return $link;
    }

    /**
     * The tutor declines a pending invitation -> "revoked".
     */
    public function decline(CareRelationship $link, User $tutor): CareRelationship
    {
        $link = DB::transaction(function () use ($link, $tutor) {
            $link = CareRelationship::lockForUpdate()->findOrFail($link->id);

            abort_unless($link->status === CareRelationship::STATUS_PENDING, 409, 'Cette invitation n’est plus valable.');

            $this->close($link);

            ActivityLogger::log($tutor, $link->patient_id, 'care_link.declined', $link, $tutor->name . ' a refusé l’invitation');

            return $link;
        });

        $link->patient->notify(new CareLinkNotification($link, CareLinkNotification::EVENT_DECLINED));

        return $link;
    }

    /**
     * End a pending or active link.
     *  - by the patient : revoke the access (or cancel the invitation) -> the tutor is notified
     *  - by the tutor   : leave -> the patient is notified
     * Access stops at once: every check only accepts "active" links.
     */
    public function revoke(CareRelationship $link, User $by): CareRelationship
    {
        $wasPending = false;

        $link = DB::transaction(function () use ($link, $by, &$wasPending) {
            $link = CareRelationship::lockForUpdate()->findOrFail($link->id);

            abort_if($link->status === CareRelationship::STATUS_REVOKED, 409, 'Ce lien est déjà terminé.');

            $wasPending = $link->status === CareRelationship::STATUS_PENDING;
            $byPatient = $by->id === $link->patient_id;

            $this->close($link);

            ActivityLogger::log(
                $by,
                $link->patient_id,
                $byPatient ? 'care_link.revoked' : 'care_link.left',
                $link,
                $byPatient
                    ? ($wasPending ? 'Invitation annulée pour ' : 'Accès retiré à ') . $link->tutor->name
                    : $link->tutor->name . ' a quitté l’accompagnement',
                ['previous_status' => $wasPending ? CareRelationship::STATUS_PENDING : CareRelationship::STATUS_ACTIVE]
            );

            return $link;
        });

        if ($by->id === $link->patient_id) {
            $link->tutor->notify(new CareLinkNotification($link, CareLinkNotification::EVENT_REVOKED, $wasPending));
        } else {
            $link->patient->notify(new CareLinkNotification($link, CareLinkNotification::EVENT_LEFT));
        }

        return $link;
    }

    /**
     * Only the 3 visible permissions, as true/false. Missing = false. Stock = always false.
     */
    private function normalizePermissions(array $permissions): array
    {
        $values = [];

        foreach (self::VISIBLE_PERMISSIONS as $permission) {
            $values[$permission] = (bool) ($permissions[$permission] ?? false);
        }

        return $values;
    }

    private function visiblePermissionsOf(CareRelationship $link): array
    {
        $values = [];

        foreach (self::VISIBLE_PERMISSIONS as $permission) {
            $values[$permission] = (bool) $link->{$permission};
        }

        return $values;
    }

    /**
     * Status "revoked", date, and all permissions back to false.
     */
    private function close(CareRelationship $link): void
    {
        $link->fill(array_fill_keys(CareRelationship::PERMISSIONS, false));
        $link->status = CareRelationship::STATUS_REVOKED;
        $link->revoked_at = now();
        $link->save();
    }
}
