<?php

namespace App\Providers;

use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Support\Facades\URL;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Forgotten password: the link opens the React page (not a Laravel page)
        ResetPassword::createUrlUsing(fn (User $user, string $token) => self::lienReinitialisation($user, $token));

        // The email itself, in French
        ResetPassword::toMailUsing(fn (User $user, string $token) => (new MailMessage)
            ->subject('MediTrack — Réinitialisation de votre mot de passe')
            ->greeting('Bonjour,')
            ->line('Vous avez demandé à réinitialiser le mot de passe de votre compte MediTrack.')
            ->action('Choisir un nouveau mot de passe', self::lienReinitialisation($user, $token))
            ->line('Ce lien est valable 60 minutes et ne peut être utilisé qu’une seule fois.')
            ->line('Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.')
            ->salutation('L’équipe MediTrack'));

        // Email confirmation: a signed link to the API, valid 24 hours, tied to this address
        VerifyEmail::createUrlUsing(fn (User $user) => URL::temporarySignedRoute(
            'verification.verify',
            now()->addHours(24),
            ['id' => $user->getKey(), 'hash' => sha1($user->getEmailForVerification())]
        ));

        VerifyEmail::toMailUsing(fn (User $user, string $url) => (new MailMessage)
            ->subject('MediTrack — Confirmez votre adresse e-mail')
            ->greeting('Bonjour ' . $user->name . ',')
            ->line('Merci d’avoir créé votre compte MediTrack. Pour l’activer, confirmez votre adresse e-mail :')
            ->action('Confirmer mon adresse e-mail', $url)
            ->line('Ce lien est valable 24 heures. Passé ce délai, demandez un nouveau lien depuis la page de connexion.')
            ->line('Si vous n’avez pas créé de compte MediTrack, ignorez simplement ce message.')
            ->salutation('L’équipe MediTrack'));
    }

    private static function lienReinitialisation(User $user, string $token): string
    {
        return rtrim(config('meditrack.frontend_url'), '/')
            .'/?reinitialisation='.urlencode($token)
            .'&email='.urlencode($user->getEmailForPasswordReset());
    }
}
