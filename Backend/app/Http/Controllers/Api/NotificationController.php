<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DoseRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The in-app notifications (the bell).
 * A user only ever sees and changes THEIR OWN notifications:
 * every query starts from $request->user()->notifications().
 */
class NotificationController extends Controller
{
    /**
     * GET /api/notifications : my latest notifications + unread count.
     * For a dose notification, "dose_open" says if the dose can still be answered
     * (so the app never shows "J'ai pris" for a dose already answered).
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $notifications = $user->notifications()->latest()->take(30)->get();

        $doseIds = $notifications->pluck('data.dose_record_id')->filter()->unique()->values();
        $doses = DoseRecord::whereIn('id', $doseIds)->get(['id', 'status', 'scheduled_at'])->keyBy('id');

        $data = $notifications->map(function ($notification) use ($doses) {
            $donnees = $notification->data;
            $dose = isset($donnees['dose_record_id']) ? $doses->get($donnees['dose_record_id']) : null;

            // Same rule as DoseController: pending, or "missed" earlier today
            $doseOpen = $dose !== null && (
                $dose->status === DoseRecord::STATUS_PENDING
                || ($dose->status === DoseRecord::STATUS_MISSED && $dose->scheduled_at->isToday())
            );

            return [
                'id' => $notification->id,
                'kind' => $donnees['kind'] ?? null,
                'title' => $donnees['title'] ?? '',
                'message' => $donnees['message'] ?? '',
                'actions' => $donnees['actions'] ?? [],
                'dose_record_id' => $donnees['dose_record_id'] ?? null,
                'patient_id' => $donnees['patient_id'] ?? null,
                'alert_id' => $donnees['alert_id'] ?? null,
                'dose_status' => $dose?->status,
                'dose_open' => $doseOpen,
                'read_at' => $notification->read_at?->toIso8601String(),
                'created_at' => $notification->created_at->toIso8601String(),
            ];
        });

        return response()->json([
            'data' => $data,
            'unread_count' => $user->unreadNotifications()->count(),
        ]);
    }

    /**
     * PATCH /api/notifications/{id}/read : mark ONE of my notifications as read.
     * findOrFail on MY notifications: someone else's id gives a 404.
     */
    public function markRead(Request $request, string $id): JsonResponse
    {
        $request->user()->notifications()->findOrFail($id)->markAsRead();

        return response()->json([
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    /**
     * PATCH /api/notifications/read-all : mark all my notifications as read.
     */
    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->json(['unread_count' => 0]);
    }
}
