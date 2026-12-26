<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Sent once, right after the email address is confirmed.
 * Short, role-specific first steps (no medical advice).
 */
class WelcomeNotification extends Notification
{
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $message = (new MailMessage)
            ->subject('Bienvenue sur MediTrack')
            ->greeting('Bienvenue ' . $notifiable->name . ' !')
            ->line('Votre adresse e-mail est confirmée : votre compte MediTrack est prêt.');

        if ($notifiable->role === User::ROLE_TUTOR) {
            $message
                ->line('Pour commencer : demandez à la personne que vous accompagnez de vous inviter depuis « Mes accompagnants », avec l’adresse e-mail de ce compte.')
                ->line('Elle choisit elle-même ce que vous pouvez faire, et peut le modifier à tout moment.');
        } else {
            $message
                ->line('Pour commencer : ajoutez vos médicaments, puis planifiez vos traitements tels qu’ils ont été prescrits.')
                ->line('MediTrack vous rappellera vos prises et vous préviendra quand un stock devient faible.');
        }

        return $message
            ->action('Se connecter', rtrim(config('meditrack.frontend_url'), '/') . '/')
            ->line('MediTrack aide à suivre un traitement ; il ne remplace pas l’avis de votre médecin ou de votre pharmacien.')
            ->salutation('L’équipe MediTrack');
    }
}
