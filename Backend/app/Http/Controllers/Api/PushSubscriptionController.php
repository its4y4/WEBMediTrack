<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use NotificationChannels\WebPush\PushSubscription;

/**
 * Saves or removes the "push mailbox" of the current browser
 * for the logged-in user (Web Push, Step 3).
 *
 * A user can have several subscriptions (one per browser).
 * The encryption keys are never sent back in responses.
 */
class PushSubscriptionController extends Controller
{
    // POST /api/push-subscriptions
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'string', 'url:https', 'max:' . PushSubscription::ENDPOINT_MAX_LENGTH],
            'keys.p256dh' => ['required', 'string', 'max:255'],
            'keys.auth' => ['required', 'string', 'max:255'],
            'content_encoding' => ['nullable', 'string', 'in:aesgcm,aes128gcm'],
        ]);

        // Creates the subscription, or updates it if this browser is already saved.
        // If the same browser belonged to another user (shared computer),
        // the package removes the old owner's subscription first.
        $request->user()->updatePushSubscription(
            $data['endpoint'],
            $data['keys']['p256dh'],
            $data['keys']['auth'],
            $data['content_encoding'] ?? 'aes128gcm'
        );

        return response()->json(['message' => 'Notifications activées sur ce navigateur.'], 201);
    }

    // POST /api/push-subscriptions/check   (body: { "endpoint": "..." })
    // Does THIS browser's subscription belong to the logged-in user?
    // Only answers yes/no about the user's own subscriptions: nothing about other users.
    public function check(Request $request): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'string', 'max:' . PushSubscription::ENDPOINT_MAX_LENGTH],
        ]);

        return response()->json([
            'active' => $request->user()->pushSubscriptions()->where('endpoint', $data['endpoint'])->exists(),
        ]);
    }

    // DELETE /api/push-subscriptions   (body: { "endpoint": "..." })
    public function destroy(Request $request): JsonResponse
    {
        $data = $request->validate([
            'endpoint' => ['required', 'string', 'max:' . PushSubscription::ENDPOINT_MAX_LENGTH],
        ]);

        // Only deletes a subscription that belongs to the current user.
        $request->user()->deletePushSubscription($data['endpoint']);

        return response()->json(['message' => 'Notifications désactivées sur ce navigateur.']);
    }
}
