<?php

namespace App\Services;

use App\Models\CareRelationship;
use App\Models\SupervisorAssignment;
use App\Models\User;
use App\Notifications\AccountClosedNotification;
use App\Notifications\AccountDeletedMail;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Deletes a patient or tutor account for good ("Supprimer mon compte").
 *
 * What MySQL already does on its own (foreign keys of our migrations):
 *  - patient : medications -> treatments -> times + doses, stock movements,
 *              alerts, tutor links, supervisor assignments, journal lines about them
 *  - tutor   : their links; what they did for a patient stays in that patient's
 *              history, with the author left empty ("nullOnDelete")
 * What we must do here (no foreign key possible):
 *  - login tokens, password-reset tokens, sessions
 *  - notifications in OTHER people's bells that talk about this patient
 *  - (the user's own notifications and push subscriptions: User::booted())
 */
class SuppressionCompte
{
    public function supprimer(User $user): void
    {
        $nom = $user->name;
        $email = $user->email;

        // Who must be told, read BEFORE the links disappear with the account
        if ($user->isPatient()) {
            $liens = CareRelationship::where('patient_id', $user->id)
                ->whereIn('status', [CareRelationship::STATUS_ACTIVE, CareRelationship::STATUS_PENDING])
                ->get();
            $aPrevenir = User::whereIn('id', $liens->pluck('tutor_id'))
                ->orWhereIn('id', SupervisorAssignment::where('patient_id', $user->id)
                    ->where('status', SupervisorAssignment::STATUS_ACTIVE)
                    ->pluck('supervisor_id'))
                ->get();
            $sujet = AccountClosedNotification::ABOUT_PATIENT;
        } else {
            $liens = CareRelationship::where('tutor_id', $user->id)
                ->whereIn('status', [CareRelationship::STATUS_ACTIVE, CareRelationship::STATUS_PENDING])
                ->get();
            $aPrevenir = User::whereIn('id', $liens->pluck('patient_id'))->get();
            $sujet = AccountClosedNotification::ABOUT_TUTOR;
        }

        DB::transaction(function () use ($user, $liens, $nom, $email) {
            if ($user->isPatient()) {
                // Tutors' bells: reminders / missed doses about this patient (they contain their health data)
                DatabaseNotification::where('data->patient_id', $user->id)->delete();
            } else {
                // The patients' journals keep a trace that the accompaniment ended
                foreach ($liens->where('status', CareRelationship::STATUS_ACTIVE) as $lien) {
                    ActivityLogger::log(
                        null,
                        $lien->patient_id,
                        'care_link.account_deleted',
                        null,
                        $nom . ' a supprimé son compte : accompagnement terminé'
                    );
                }
            }

            // Old invitations in the bells would open a link that no longer exists
            $idsLiens = CareRelationship::where('patient_id', $user->id)->orWhere('tutor_id', $user->id)->pluck('id');
            foreach ($idsLiens as $idLien) {
                DatabaseNotification::where('data->care_relationship_id', $idLien)->delete();
            }

            $user->tokens()->delete();
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();

            $user->delete(); // the foreign keys erase the rest (see above)
        });

        // After the deletion: never let an email or push failure cancel it
        foreach ($aPrevenir as $personne) {
            EnvoiEmail::envoyer($personne, new AccountClosedNotification($nom, $sujet));
        }
        EnvoiEmail::envoyer(Notification::route('mail', $email), new AccountDeletedMail($nom));
    }
}
