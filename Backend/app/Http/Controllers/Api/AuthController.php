<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\EnvoiEmail;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * POST /api/register : create an account (patient or tutor only).
     * No token: the account must first confirm its email with the link we send.
     */
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'], // needs password_confirmation
            'role' => ['required', Rule::in([User::ROLE_PATIENT, User::ROLE_TUTOR])], // no self-registered supervisors
            'phone' => ['nullable', 'string', 'max:20'],
            'language' => ['nullable', Rule::in(['fr', 'ar'])],
        ]);

        // If no language was sent, keep the default (French)
        $data['language'] = $data['language'] ?? 'fr';

        $user = User::create($data); // the password is hashed automatically (cast "hashed")

        // If the email cannot be sent (SMTP problem), the account still exists:
        // the person can ask for a new link from the login page.
        $envoye = EnvoiEmail::envoyer($user, new VerifyEmail);

        return response()->json([
            'message' => $envoye
                ? 'Compte créé. Ouvrez l’e-mail que nous venons d’envoyer pour confirmer votre adresse.'
                : 'Compte créé, mais l’e-mail de confirmation n’a pas pu être envoyé. Demandez un nouveau lien depuis la page de connexion.',
            'email' => $user->email,
            'email_sent' => $envoye,
        ], 201); // 201 = "Created"
    }

    /**
     * POST /api/login : check email + password and return a token.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        // Same message for "unknown email" and "wrong password": never reveal which one
        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Email ou mot de passe incorrect.'],
            ]);
        }

        // Checked AFTER the password, so we don't reveal that the account exists
        if (! $user->isActive()) {
            return response()->json(['message' => 'Ce compte est désactivé.'], 403); // 403 = "Forbidden"
        }

        // Email not confirmed yet: no token. "code" lets React show the "send the link again" button.
        if (! $user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Confirmez d’abord votre adresse e-mail avec le lien que nous vous avons envoyé.',
                'code' => 'email_non_verifie',
            ], 403);
        }

        $token = $user->createToken('meditrack')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
        ]);
    }

    /**
     * GET /api/me : the logged-in user (React uses it to know the role).
     */
    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'user' => $request->user(),
        ]);
    }

    /**
     * POST /api/logout : delete ONLY the token used for this request.
     */
    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Déconnexion réussie.']);
    }
}