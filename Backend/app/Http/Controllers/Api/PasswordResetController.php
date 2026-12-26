<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\PasswordChangedNotification;
use App\Services\ActivityLogger;
use App\Services\EnvoiEmail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password as RegleMotDePasse;
use Illuminate\Validation\ValidationException;

/**
 * Forgotten password, with Laravel's password broker:
 *   POST /api/forgot-password : sends a link by email (valid 60 min, see config/auth.php)
 *   POST /api/reset-password  : checks the link and saves the new password
 *
 * Security:
 *   - same answer whether the email exists or not (nobody can test which emails have an account);
 *   - the token is stored HASHED in password_reset_tokens, expires after 60 minutes
 *     and is deleted once used (one use only);
 *   - one request per email per minute (broker "throttle") + route throttling;
 *   - after a reset, every session of the account is signed out.
 *
 * Local / demo: MAIL_MAILER=log -> the email is written in storage/logs/laravel.log.
 * Production needs a real mail service (SMTP, Mailgun…).
 */
class PasswordResetController extends Controller
{
    private const MESSAGE_ENVOI = 'Si un compte existe avec cette adresse, un e-mail de réinitialisation vient d’être envoyé. Le lien est valable 60 minutes.';

    public function forgot(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ], [
            'email.required' => 'L’adresse e-mail est obligatoire.',
            'email.email' => 'L’adresse e-mail n’est pas valide.',
        ]);

        $user = User::where('email', $data['email'])->first();

        // A disabled account gets no link, but the answer stays the same
        if ($user && $user->isActive()) {
            Password::sendResetLink(['email' => $user->email]);
        }

        return response()->json(['message' => self::MESSAGE_ENVOI]);
    }

    public function reset(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string', 'confirmed', RegleMotDePasse::min(8)],
        ], [
            'password.confirmed' => 'Les deux mots de passe ne sont pas identiques.',
            'password.min' => 'Le mot de passe doit contenir au moins 8 caractères.',
        ]);

        $user = User::where('email', $data['email'])->first();
        if ($user && ! $user->isActive()) {
            throw ValidationException::withMessages(['token' => ['Ce lien de réinitialisation est invalide ou a expiré.']]);
        }

        $utilisateur = null;

        $statut = Password::reset($data, function (User $user, string $password) use (&$utilisateur) {
            $utilisateur = $user;
            $user->password = $password; // hashed automatically (cast "hashed")

            // The emailed link proves the person owns this mailbox: the address is confirmed too
            // (otherwise someone who never confirmed could stay locked out)
            if (! $user->hasVerifiedEmail()) {
                $user->email_verified_at = now();
            }
            $user->setRememberToken(Str::random(60));
            $user->save();

            // Signed out everywhere: whoever had the old password loses access
            $user->tokens()->delete();

            ActivityLogger::log(
                $user,
                $user->isPatient() ? $user->id : null,
                'account.password_reset',
                $user,
                'Mot de passe réinitialisé par lien e-mail'
            );
        });

        if ($statut !== Password::PASSWORD_RESET) {
            // Wrong / expired / already used token, or unknown email: one single message
            throw ValidationException::withMessages(['token' => ['Ce lien de réinitialisation est invalide ou a expiré.']]);
        }

        EnvoiEmail::envoyer($utilisateur, new PasswordChangedNotification);

        return response()->json(['message' => 'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.']);
    }
}
