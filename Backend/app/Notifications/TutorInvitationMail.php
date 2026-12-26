<?php

namespace App\Notifications;

use App\Models\CareRelationship;
use App\Services\CareLinkService;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Email to an EXISTING tutor account: "X invites you to accompany them".
 * (The in-app bell + push are still sent by CareLinkNotification.)
 * Only invitations to existing tutor accounts are possible, so the app
 * can never be used to send emails to arbitrary addresses.
 */
class TutorInvitationMail extends Notification
{
    private const LIBELLES = [
        'can_confirm_doses' => 'confirmer ses prises',
        'can_manage_medications' => 'ajouter et modifier ses médicaments',
        'can_manage_treatments' => 'saisir et modifier ses traitements',
        'can_manage_stock' => 'ajouter du stock (nouvelle boîte)',
    ];

    public function __construct(public CareRelationship $link, public string $patientName)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $droits = collect(CareLinkService::VISIBLE_PERMISSIONS)
            ->filter(fn ($permission) => (bool) $this->link->{$permission})
            ->map(fn ($permission) => self::LIBELLES[$permission] ?? $permission)
            ->values();

        $message = (new MailMessage)
            ->subject('MediTrack — ' . $this->patientName . ' vous invite à l’accompagner')
            ->greeting('Bonjour ' . $notifiable->name . ',')
            ->line('**' . $this->patientName . '** vous invite à l’accompagner dans le suivi de son traitement sur MediTrack.');

        $message->line($droits->isEmpty()
            ? 'Vous pourrez consulter son suivi. Aucune action particulière ne vous est confiée pour l’instant.'
            : 'Vous pourrez consulter son suivi et : ' . $droits->implode(', ') . '.');

        return $message
            ->line('Connectez-vous pour accepter ou refuser l’invitation.')
            ->action('Voir l’invitation', rtrim(config('meditrack.frontend_url'), '/') . '/')
            ->line('Si vous ne connaissez pas cette personne, refusez simplement l’invitation.')
            ->salutation('L’équipe MediTrack');
    }
}
