<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "This person deleted their MediTrack account", sent to the people linked to them:
 *  - a patient deleted their account -> their tutors and supervisors
 *  - a tutor deleted their account   -> the patients they accompanied
 *
 * It only receives the NAME (a string), never the deleted User model:
 * the account no longer exists when the notification is written.
 * The browser push gives the first name only, no health information (decision D6).
 */
class AccountClosedNotification extends Notification
{
    public const ABOUT_PATIENT = 'patient'; // the deleted account was a patient
    public const ABOUT_TUTOR = 'tutor';     // the deleted account was a tutor

    public function __construct(
        public string $name,
        public string $about,
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['database', WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, $notification): WebPushMessage
    {
        $prenom = Str::before(trim($this->name), ' ');

        return (new WebPushMessage)
            ->title($this->about === self::ABOUT_PATIENT ? 'Compte patient supprimé' : 'Accompagnement terminé')
            ->body("{$prenom} a supprimé son compte MediTrack.")
            ->icon('/icon-192.png')
            ->options(['TTL' => 86400])
            ->data(['open_path' => '/']);
    }

    public function toArray(object $notifiable): array
    {
        [$title, $message] = $this->about === self::ABOUT_PATIENT
            ? ['Compte patient supprimé', sprintf('%s a supprimé son compte MediTrack. Son suivi n’est plus disponible.', $this->name)]
            : ['Accompagnement terminé', sprintf('%s a supprimé son compte MediTrack et ne vous accompagne plus.', $this->name)];

        return [
            'kind' => 'account_closed',
            'title' => $title,
            'message' => $message,
            'actions' => [],
        ];
    }
}
