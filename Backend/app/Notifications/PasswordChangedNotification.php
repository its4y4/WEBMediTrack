<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Security email: "your password was changed".
 * Sent after a change in "Mon profil" AND after a reset with the emailed link,
 * so the owner notices at once if someone else did it.
 */
class PasswordChangedNotification extends Notification
{
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('MediTrack — Votre mot de passe a été modifié')
            ->greeting('Bonjour ' . $notifiable->name . ',')
            ->line('Le mot de passe de votre compte MediTrack vient d’être modifié (' . now()->format('d/m/Y à H:i') . ' UTC).')
            ->line('Par sécurité, toutes les autres sessions ouvertes ont été fermées.')
            ->line('**Ce n’était pas vous ?** Utilisez tout de suite « Mot de passe oublié » sur la page de connexion pour reprendre le contrôle de votre compte.')
            ->action('Ouvrir MediTrack', rtrim(config('meditrack.frontend_url'), '/') . '/')
            ->salutation('L’équipe MediTrack');
    }
}
