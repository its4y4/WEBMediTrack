<?php

namespace App\Notifications;

use App\Models\DoseRecord;
use App\Notifications\Concerns\BuildsDosePush;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Str;
use NotificationChannels\WebPush\WebPushChannel;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * "Prise non confirmée": no answer after expected answer periods (15 mins-30 mins).
 * One notification, worded for each recipient:
 *   - the patient    : can still answer the same day
 *   - a tutor        : can answer only with "can_confirm_doses", otherwise just view
 *   - a supervisor   : view the alert (read-only)
 * Neutral wording: we only know there was no answer, not that the dose was forgotten.
 */
class DoseNotAnsweredNotification extends Notification
{
    use BuildsDosePush;

    public const AUDIENCE_PATIENT = 'patient';
    public const AUDIENCE_TUTOR = 'tutor';
    public const AUDIENCE_SUPERVISOR = 'supervisor';

    public function __construct(
        public DoseRecord $dose,
        public string $audience,
        public bool $canAnswer = false,
        public ?int $alertId = null,
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['database', WebPushChannel::class];
    }

    /**
     * The browser notification. It can appear on screen over other apps, so:
     *   - the patient sees the medication (their own device),
     *   - tutors and supervisors see only the patient's first name, no medication.
     */
    public function toWebPush(object $notifiable, $notification): WebPushMessage
    {
        if ($this->audience === self::AUDIENCE_PATIENT) {
            $data = $this->toArray($notifiable);

            return $this->buildDosePush($notifiable, $this->dose, $data['title'], $data['message'], canAnswer: true);
        }

        $patient = $this->dose->treatmentSchedule->medication->patient;
        $firstName = Str::before(trim($patient->name), ' ');
        $time = $this->dose->scheduled_at->format('H:i');

        return $this->buildDosePush(
            $notifiable,
            $this->dose,
            'Prise non confirmée',
            "Une prise de {$firstName} prévue à {$time} n’a pas été confirmée.",
            canAnswer: $this->audience === self::AUDIENCE_TUTOR && $this->canAnswer,
            takenLabel: 'Confirmer la prise',
            skippedLabel: 'Non prise',
        );
    }

    public function toArray(object $notifiable): array
    {
        $medication = $this->dose->treatmentSchedule->medication;
        $patient = $medication->patient;
        $time = $this->dose->scheduled_at->format('H:i');
        $medicationName = trim($medication->name . ' ' . ($medication->dosage ?? ''));

        if ($this->audience === self::AUDIENCE_PATIENT) {
            $title = 'Prise non confirmée';
            $message = "Votre prise de {$medicationName} prévue à {$time} n’a pas été confirmée. Vous pouvez encore répondre aujourd’hui.";
            $actions = ['answer_dose'];
        } else {
            $title = "Prise non confirmée — {$patient->name}";
            $message = "{$patient->name} n’a pas confirmé la prise de {$medicationName} prévue à {$time}.";
            $actions = match (true) {
                $this->audience === self::AUDIENCE_TUTOR && $this->canAnswer => ['answer_dose'],
                $this->audience === self::AUDIENCE_SUPERVISOR => ['view_alert'],
                default => ['view_patient'],
            };
        }

        return [
            'kind' => 'dose_not_answered',
            'audience' => $this->audience,
            'title' => $title,
            'message' => $message,
            'dose_record_id' => $this->dose->id,
            'patient_id' => $patient->id,
            'alert_id' => $this->alertId,
            'actions' => $actions,
        ];
    }
}
