<?php

namespace App\Notifications;

use App\Models\DoseRecord;
use Illuminate\Notifications\Notification;

/**
 * Reminder sent to the PATIENT: at the planned time ("reminder"),
 * then again if there is no answer after D1 ("follow_up").
 * A reminder never means the dose was taken: only the patient's answer does.
 */
class DoseReminderNotification extends Notification
{
    public const KIND_REMINDER = 'dose_reminder';
    public const KIND_FOLLOW_UP = 'dose_follow_up';

    public function __construct(
        public DoseRecord $dose,
        public string $kind = self::KIND_REMINDER,
    ) {
    }

    /**
     * Channels. "database" = the in-app bell (Web Push is added in step 3).
     */
    public function via(object $notifiable): array
    {
        return ['database'];
    }

    /**
     * What is stored in notifications.data (JSON) and shown in the app.
     */
    public function toArray(object $notifiable): array
    {
        $medication = $this->dose->treatmentSchedule->medication;
        $time = $this->dose->scheduled_at->format('H:i');

        return [
            'kind' => $this->kind,
            'title' => $this->kind === self::KIND_FOLLOW_UP
                ? 'Rappel : prise à confirmer'
                : 'C’est l’heure de votre prise',
            'message' => sprintf(
                '%s %s — %s %s à %s.',
                $medication->name,
                $medication->dosage ?? '',
                (float) $this->dose->planned_quantity + 0,
                $medication->stock_unit,
                $time
            ),
            'dose_record_id' => $this->dose->id,
            'patient_id' => $medication->patient_id,
            // Buttons the app may show: the patient can always answer their own dose
            'actions' => ['answer_dose'],
        ];
    }
}
