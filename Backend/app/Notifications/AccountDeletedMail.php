<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Confirmation email "your account was deleted".
 * Sent AFTER the deletion to the old address (Notification::route('mail', ...)),
 * so it receives the name as a string: there is no User any more.
 */
class AccountDeletedMail extends Notification
{
    public function __construct(public string $name)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('MediTrack — Votre compte a été supprimé')
            ->greeting('Bonjour ' . $this->name . ',')
            ->line('Votre compte MediTrack a été supprimé le ' . now()->format('d/m/Y à H:i') . ' UTC, à votre demande.')
            ->line('Vos informations (médicaments, traitements, historique des prises, alertes) ont été effacées et les personnes qui vous accompagnaient n’y ont plus accès.')
            ->line('**Ce n’était pas vous ?** Répondez à cet e-mail pour nous prévenir.')
            ->line('Vous pourrez toujours créer un nouveau compte si vous le souhaitez.')
            ->salutation('L’équipe MediTrack');
    }
}
