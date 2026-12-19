<?php

namespace App\Services;

use App\Models\DoseRecord;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;

/**
 * Builds the signed links used by the buttons of a push notification.
 *
 * Why: the service worker (sw.js) has no login token, so it cannot call POST /api/doses.
 * Instead, each button carries a link that is valid ONLY for:
 *   - one dose, one answer ("taken" or "skipped"), one user,
 *   - until the end of the dose's day (after that, the dose cannot be changed anyway).
 * Laravel signs the link: changing any part of it (dose, answer, user, expiry) breaks the signature.
 * The permission is checked AGAIN when the link is used (PushActionController).
 */
class PushActionLinks
{
    public static function expiresAt(DoseRecord $dose): Carbon
    {
        return $dose->scheduled_at->copy()->endOfDay();
    }

    /**
     * @return array{taken: string, skipped: string}
     */
    public static function forDose(DoseRecord $dose, User $user): array
    {
        $expires = self::expiresAt($dose);

        $link = fn (string $status) => URL::temporarySignedRoute('push.dose-answer', $expires, [
            'dose' => $dose->id,
            'status' => $status,
            'user' => $user->id,
        ]);

        return [
            DoseRecord::STATUS_TAKEN => $link(DoseRecord::STATUS_TAKEN),
            DoseRecord::STATUS_SKIPPED => $link(DoseRecord::STATUS_SKIPPED),
        ];
    }

    /**
     * How long the push service keeps the message if the browser is offline (seconds).
     * No point delivering it after the dose's day.
     */
    public static function ttlSeconds(DoseRecord $dose): int
    {
        return max(60, (int) now()->diffInSeconds(self::expiresAt($dose), false));
    }
}
