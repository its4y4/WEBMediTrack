<?php

namespace App\Services;

use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Sends one email notification WITHOUT ever breaking the action that triggered it.
 *
 * Why: if Gmail (SMTP) is misconfigured or unreachable, Laravel throws an exception.
 * The account / invitation / password change must still be saved: we log the problem
 * (storage/logs/laravel.log) and return false so the caller can tell the user.
 */
class EnvoiEmail
{
    public static function envoyer(object $destinataire, Notification $notification): bool
    {
        try {
            $destinataire->notify($notification);

            return true;
        } catch (Throwable $erreur) {
            Log::error('MediTrack : e-mail non envoyé', [
                'notification' => $notification::class,
                'destinataire_id' => $destinataire->id ?? null,
                'erreur' => $erreur->getMessage(),
            ]);

            return false;
        }
    }
}
