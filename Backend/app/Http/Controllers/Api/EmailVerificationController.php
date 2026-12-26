<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\WelcomeNotification;
use App\Services\ActivityLogger;
use App\Services\EnvoiEmail;
use Illuminate\Auth\Events\Verified;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Email confirmation (an account cannot log in before it is confirmed).
 */
class EmailVerificationController extends Controller
{
    /**
     * GET /api/email/verify/{id}/{hash}?expires=…&signature=… (the link in the email)
     *
     * The signature proves the link was made by Laravel and not modified, and that it has not expired.
     * No login is needed: clicking the link IS the proof of owning the mailbox.
     * The user is then sent back to the React app with ?verification=ok|deja|expire|invalide.
     */
    public function verify(Request $request, int $id, string $hash): RedirectResponse
    {
        if (! $request->hasValidSignature()) {
            return $this->retourApplication('expire'); // expired, or the link was changed
        }

        $user = User::find($id);

        // The hash is sha1(email): a link stays tied to the address it was sent to
        if (! $user || ! hash_equals(sha1($user->getEmailForVerification()), $hash)) {
            return $this->retourApplication('invalide');
        }

        if ($user->hasVerifiedEmail()) {
            return $this->retourApplication('deja');
        }

        $user->markEmailAsVerified();
        event(new Verified($user));

        ActivityLogger::log($user, $user->role === User::ROLE_PATIENT ? $user->id : null, 'account.email_verified', $user, 'Adresse e-mail confirmée');

        EnvoiEmail::envoyer($user, new WelcomeNotification);

        return $this->retourApplication('ok');
    }

    /**
     * POST /api/email/verification-notification { email } : send the link again.
     * Same answer whether the account exists or not (never reveal who has an account).
     */
    public function resend(Request $request): JsonResponse
    {
        $donnees = $request->validate(['email' => ['required', 'email']]);

        $user = User::where('email', $donnees['email'])->first();

        if ($user && $user->isActive() && ! $user->hasVerifiedEmail()) {
            EnvoiEmail::envoyer($user, new VerifyEmail);
        }

        return response()->json([
            'message' => 'Si un compte non confirmé existe pour cette adresse, un nouveau lien vient d’être envoyé.',
        ]);
    }

    private function retourApplication(string $resultat): RedirectResponse
    {
        return redirect()->away(rtrim(config('meditrack.frontend_url'), '/') . '/?verification=' . $resultat);
    }
}
