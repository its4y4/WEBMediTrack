<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Notifications\PasswordChangedNotification;
use App\Services\ActivityLogger;
use App\Services\EnvoiEmail;
use App\Services\ExportDonnees;
use App\Services\SuppressionCompte;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/**
 * "Mon profil" for the 3 roles: the logged-in user changes HIS OWN account only.
 *   PATCH /api/me          : name, phone, language
 *   PUT   /api/me/password : current password + new password (twice)
 *   GET   /api/me/export   : download all my data (JSON file)
 *   DELETE /api/me         : delete my account for good (current password required)
 * The email and the role cannot be changed here (the email is the login,
 * the role decides the permissions).
 */
class AccountController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            // digits, spaces, +, -, . and ( ) only, e.g. "+212 6 12 34 56 78"
            'phone' => ['nullable', 'string', 'max:20', 'regex:/^[0-9+\-.\s()]*$/'],
            'language' => ['required', Rule::in(['fr', 'ar'])],
        ], [
            'name.required' => 'Le nom est obligatoire.',
            'name.min' => 'Le nom doit contenir au moins 2 caractères.',
            'phone.regex' => 'Le numéro de téléphone contient des caractères non autorisés.',
            'phone.max' => 'Le numéro de téléphone est trop long.',
        ]);

        $data['name'] = trim($data['name']);
        $data['phone'] = isset($data['phone']) && trim($data['phone']) !== '' ? trim($data['phone']) : null;

        $before = $user->only(['name', 'phone', 'language']);
        $user->fill($data);

        if ($user->isDirty()) {
            $user->save();

            ActivityLogger::log(
                $user,
                $user->isPatient() ? $user->id : null,
                'account.updated',
                $user,
                'Informations du compte modifiées',
                ['before' => $before, 'after' => $user->only(['name', 'phone', 'language'])]
            );
        }

        return response()->json([
            'message' => 'Vos informations ont été enregistrées.',
            'user' => $user,
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', Password::min(8), 'different:current_password'],
        ], [
            'password.confirmed' => 'Les deux nouveaux mots de passe ne sont pas identiques.',
            'password.min' => 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
            'password.different' => 'Le nouveau mot de passe doit être différent de l’actuel.',
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Le mot de passe actuel est incorrect.'],
            ]);
        }

        $user->password = $data['password']; // hashed automatically (cast "hashed")
        $user->save();

        // Security: every OTHER session (another phone, another browser) is signed out
        $currentTokenId = $user->currentAccessToken()?->id;
        $user->tokens()->when($currentTokenId, fn ($query) => $query->whereKeyNot($currentTokenId))->delete();

        ActivityLogger::log(
            $user,
            $user->isPatient() ? $user->id : null,
            'account.password_changed',
            $user,
            'Mot de passe modifié'
        );

        // Security email: if it was not them, they know at once
        EnvoiEmail::envoyer($user, new PasswordChangedNotification);

        return response()->json([
            'message' => 'Votre mot de passe a été modifié. Les autres sessions ont été déconnectées.',
        ]);
    }

    /**
     * GET /api/me/export : the user's own data as a downloadable JSON file.
     */
    public function export(Request $request, ExportDonnees $export): JsonResponse
    {
        $user = $request->user();

        ActivityLogger::log(
            $user,
            $user->isPatient() ? $user->id : null,
            'account.exported',
            $user,
            'Données du compte exportées'
        );

        $fichier = 'meditrack-mes-donnees-' . now()->format('Y-m-d') . '.json';

        return response()->json(
            $export->pour($user),
            200,
            ['Content-Disposition' => 'attachment; filename="' . $fichier . '"'],
            JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
        );
    }

    /**
     * DELETE /api/me : the patient or tutor deletes their own account, permanently.
     * The current password is required, so an unattended open session is not enough.
     * Supervisor accounts are managed by the technical administrator (terminal commands).
     */
    public function destroy(Request $request, SuppressionCompte $suppression): JsonResponse
    {
        $user = $request->user();

        abort_if(
            $user->isSupervisor(),
            403,
            'Les comptes superviseurs sont gérés par l’administrateur de MediTrack.'
        );

        $data = $request->validate([
            'current_password' => ['required', 'string'],
        ], [
            'current_password.required' => 'Saisissez votre mot de passe pour confirmer.',
        ]);

        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Le mot de passe est incorrect.'],
            ]);
        }

        $suppression->supprimer($user);

        return response()->json(['message' => 'Votre compte a été supprimé.']);
    }
}
