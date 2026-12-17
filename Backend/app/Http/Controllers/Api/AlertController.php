<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class AlertController extends Controller
{
    /**
     * PATCH /api/alerts/{alert}/review : a supervisor reviews an alert.
     *   status "reviewed" = seen, follow-up in progress
     *   status "resolved" = situation over
     * Reviewing NEVER changes the patient's treatment (sequence diagram "Examiner une alerte").
     */
    public function review(Request $request, Alert $alert): JsonResponse
    {
        Gate::authorize('review', $alert); // 404 if not visible, 403 if not a supervisor

        $donnees = $request->validate([
            'status' => ['required', 'in:reviewed,resolved'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ]);

        abort_if($alert->status === Alert::STATUS_RESOLVED, 409, 'Cette alerte est déjà résolue.');

        $utilisateur = $request->user();

        $alert->status = $donnees['status'];
        $alert->review_comment = $donnees['comment'] ?? $alert->review_comment;
        $alert->reviewed_by = $utilisateur->id;
        $alert->reviewed_at = now();
        if ($donnees['status'] === Alert::STATUS_RESOLVED) {
            $alert->resolved_at = now();
        }
        $alert->save();

        ActivityLogger::log(
            $utilisateur,
            $alert->patient_id,
            'alert.' . $donnees['status'],
            $alert,
            'Alerte ' . ($donnees['status'] === Alert::STATUS_RESOLVED ? 'résolue' : 'examinée') . ' : ' . $alert->message,
            ['comment' => $donnees['comment'] ?? null]
        );

        return response()->json([
            'data' => [
                'id' => $alert->id,
                'status' => $alert->status,
                'review_comment' => $alert->review_comment,
                'reviewed_at' => $alert->reviewed_at?->toIso8601String(),
                'resolved_at' => $alert->resolved_at?->toIso8601String(),
            ],
        ]);
    }
}
