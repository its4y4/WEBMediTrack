<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * Sent to the PATIENT when a tutor changes one of their treatments or medications, or adds stock (feature B, B7).
 * The patient stays informed of every change made for them.
 *
 * The bell (database) shows who did what. The browser push stays GENERIC:
 * no name and no medication on a lock screen (privacy decision).
 */
class PatientDataChangedNotification extends Notification
{
    private const MESSAGES = [
        'treatment.created' => ['Traitement ajouté', '%s a ajouté un traitement : %s.'],
        'treatment.updated' => ['Traitement modifié', '%s a modifié la planification : %s.'],
        'treatment.end_date_changed' => ['Traitement modifié', '%s a changé la date de fin du traitement : %s.'],
        'treatment.cancelled' => ['Traitement supprimé', '%s a supprimé un traitement (saisie à corriger) : %s.'],
        'medication.created' => ['Médicament ajouté', '%s a ajouté un médicament : %s.'],
        'medication.updated' => ['Médicament modifié', '%s a modifié le médicament : %s.'],
        'medication.deactivated' => ['Médicament retiré', '%s a retiré le médicament : %s.'],
        'stock.refill' => ['Stock ajouté', '%s a ajouté du stock : %s.'],
    ];

    public function __construct(
        public User $author,      // the tutor who made the change
        public string $action,    // same name as in the activity journal
        public string $subject,   // e.g. "Amlodipine 5 mg"
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['database', WebPushChannel::class];
    }

    public function toWebPush(object $notifiable, $notification): WebPushMessage
    {
        // The tutor's first name and WHAT kind of thing changed, never the medication
        $prenom = Str::before(trim($this->author->name), ' ');
        $quoi = match (Str::before($this->action, '.')) {
            'treatment' => 'vos traitements',
            'medication' => 'vos médicaments',
            'stock' => 'votre stock',
            default => 'votre suivi',
        };

        return (new WebPushMessage)
            ->title(self::MESSAGES[$this->action][0] ?? 'Suivi modifié')
            ->body("{$prenom} a mis à jour {$quoi}. Ouvrez MediTrack pour voir le détail.")
            ->icon('/icon-192.png') // PNG: phones do not show SVG icons in notifications
            ->tag('meditrack-suivi-modifie')
            ->renotify(true)
            ->options(['TTL' => 86400]) // one day
            ->action('Voir', 'open')
            ->data(['open_path' => '/']);
    }

    public function toArray(object $notifiable): array
    {
        [$title, $format] = self::MESSAGES[$this->action] ?? ['Suivi modifié', '%s a modifié votre suivi : %s.'];

        return [
            'kind' => 'patient_data_changed',
            'title' => $title,
            'message' => sprintf($format, $this->author->name, $this->subject),
            'action' => $this->action,
            'actions' => [],
        ];
    }

    /**
     * Notify the patient only when someone ELSE made the change.
     */
    public static function sendIfByOther(User $author, int $patientId, string $action, string $subject): void
    {
        if ($author->id === $patientId) {
            return;
        }

        User::find($patientId)?->notify(new self($author, $action, trim($subject)));
    }
}
