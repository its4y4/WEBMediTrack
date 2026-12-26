<?php

namespace App\Notifications;

use App\Models\CareRelationship;
use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * Events of a patient-tutor link (feature B).
 *  - to the TUTOR   : invited, revoked (by the patient, or invitation cancelled)
 *  - to the PATIENT : accepted, declined, left (the tutor ended the link)
 *
 * The bell (database) shows the details. The browser push stays GENERIC:
 * no name and no medical information on a lock screen (privacy decision).
 */
class CareLinkNotification extends Notification
{
    public const EVENT_INVITED = 'invited';
    public const EVENT_ACCEPTED = 'accepted';
    public const EVENT_DECLINED = 'declined';
    public const EVENT_REVOKED = 'revoked';
    public const EVENT_LEFT = 'left';

    public function __construct(
        public CareRelationship $link,
        public string $event,
        public bool $wasPending = false, // for "revoked": an invitation was cancelled, not an active link
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['database', WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, $notification): WebPushMessage
    {
        // Useful but not sensitive: first names and the event only, no health information
        $patient = Str::before(trim($this->link->patient->name), ' ');
        $tutor = Str::before(trim($this->link->tutor->name), ' ');
        [$titre, $texte] = match ($this->event) {
            self::EVENT_INVITED => ['Nouvelle invitation', "{$patient} vous invite à l’accompagner sur MediTrack."],
            self::EVENT_ACCEPTED => ['Invitation acceptée', "{$tutor} a accepté de vous accompagner."],
            self::EVENT_DECLINED => ['Invitation refusée', "{$tutor} a refusé votre invitation."],
            self::EVENT_REVOKED => $this->wasPending
                ? ['Invitation annulée', "{$patient} a annulé son invitation."]
                : ['Accompagnement terminé', "{$patient} a mis fin à votre accompagnement."],
            self::EVENT_LEFT => ['Accompagnement terminé', "{$tutor} ne vous accompagne plus."],
        };

        return (new WebPushMessage)
            ->title($titre)
            ->body($texte)
            ->icon('/icon-192.png') // PNG: phones do not show SVG icons in notifications
            ->tag('meditrack-care-link-' . $this->link->id)
            ->renotify(true)
            ->options(['TTL' => 86400]) // one day
            ->action('Voir', 'open')
            ->data(['open_path' => '/']);
    }

    public function toArray(object $notifiable): array
    {
        $patient = $this->link->patient;
        $tutor = $this->link->tutor;

        [$title, $message] = match ($this->event) {
            self::EVENT_INVITED => [
                'Nouvelle invitation',
                sprintf('%s vous invite à l’accompagner dans le suivi de ses médicaments.', $patient->name),
            ],
            self::EVENT_ACCEPTED => [
                'Invitation acceptée',
                sprintf('%s a accepté de vous accompagner.', $tutor->name),
            ],
            self::EVENT_DECLINED => [
                'Invitation refusée',
                sprintf('%s a refusé votre invitation.', $tutor->name),
            ],
            self::EVENT_REVOKED => $this->wasPending
                ? ['Invitation annulée', sprintf('%s a annulé son invitation.', $patient->name)]
                : ['Accès retiré', sprintf('%s a mis fin à votre accompagnement.', $patient->name)],
            self::EVENT_LEFT => [
                'Accompagnement terminé',
                sprintf('%s ne vous accompagne plus.', $tutor->name),
            ],
        };

        return [
            'kind' => 'care_link_' . $this->event,
            'title' => $title,
            'message' => $message,
            'care_relationship_id' => $this->link->id,
            // Tutor's bell: answer right there, or "Voir" opens the invitations on his home page
            'actions' => $this->event === self::EVENT_INVITED ? ['answer_invitation', 'view_invitation'] : [],
        ];
    }
}
