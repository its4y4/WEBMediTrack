<?php

namespace App\Notifications\Concerns;

use App\Models\DoseRecord;
use App\Services\PushActionLinks;
use NotificationChannels\WebPush\WebPushMessage;

/**
 * Shared by the dose notifications: builds the Web Push message
 * (what the browser shows outside the app, even when the tab is closed).
 *
 * The service worker (Frontend/public/sw.js) reads "data":
 *   - answer_urls : signed links for the two answer buttons (only if the user may answer)
 *   - open_path   : page to open when the notification itself is clicked
 */
trait BuildsDosePush
{
    protected function buildDosePush(
        object $notifiable,
        DoseRecord $dose,
        string $title,
        string $body,
        bool $canAnswer,
        // Symbol + few words: easier for people who read with difficulty
        string $takenLabel = '✓ Je l’ai prise',
        string $skippedLabel = '✗ Pas prise',
    ): WebPushMessage {
        $message = (new WebPushMessage)
            ->title($title)
            ->body($body)
            ->icon('/icon-192.png') // PNG: phones do not show SVG icons in notifications
            // Same tag for the same dose: the follow-up REPLACES the first reminder instead of stacking
            ->tag('meditrack-dose-' . $dose->id)
            ->renotify(true)
            // Stays on screen until the user reacts (easier for elderly patients)
            ->requireInteraction(true)
            ->options(['TTL' => PushActionLinks::ttlSeconds($dose)]);

        $data = [
            'dose_record_id' => $dose->id,
            'open_path' => '/',
            'answer_urls' => null,
        ];

        if ($canAnswer) {
            $data['answer_urls'] = PushActionLinks::forDose($dose, $notifiable);
            $message->action($takenLabel, DoseRecord::STATUS_TAKEN)
                ->action($skippedLabel, DoseRecord::STATUS_SKIPPED);
        } else {
            $message->action('Voir', 'open');
        }

        return $message->data($data);
    }
}
