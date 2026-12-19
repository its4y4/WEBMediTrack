<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DoseRecord;
use App\Models\User;
use App\Services\DoseAnswerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;

/**
 * Called by the buttons of a push notification ("Je l'ai prise" / "Je ne l'ai pas prise").
 * No login token here: the route is protected by the "signed" middleware
 * (see PushActionLinks). Everything else is checked exactly like in the app.
 */
class PushActionController extends Controller
{
    // POST /api/push-actions/doses/{dose}/{status}/{user}?expires=...&signature=...
    public function answerDose(DoseRecord $dose, string $status, User $user, DoseAnswerService $answers): JsonResponse
    {
        // A disabled account cannot act, even with a valid link
        abort_unless($user->isActive(), 403, 'Ce compte est désactivé.');

        $dose->load('treatmentSchedule.medication.patient');

        // Permission checked NOW (not when the push was sent):
        // if a tutor lost "can_confirm_doses" in the meantime, the link no longer works.
        Gate::forUser($user)->authorize('answer', $dose);

        $prise = $answers->answer($dose, $status, $user, 'push');

        return response()->json([
            'message' => $prise->status === DoseRecord::STATUS_TAKEN
                ? 'Prise confirmée.'
                : 'Prise signalée comme non prise.',
            'status' => $prise->status,
        ]);
    }
}
