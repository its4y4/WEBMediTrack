<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * POST /api/register : create an account (patient or tutor only) and return a token.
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

        $token = $user->createToken('meditrack')->plainTextToken;

        return response()->json([
            'user' => $user,
            'token' => $token,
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