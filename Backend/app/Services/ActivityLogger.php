<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

/**
 * Writes one line in the activity journal (table activity_logs, feature K).
 * Usage: ActivityLogger::log($user, $patientId, 'medication.created', $medication, 'Médicament ajouté : ...');
 */
class ActivityLogger
{
    /**
     * @param  User|null  $user  who did the action (null = the system)
     * @param  int|null  $patientId  the patient the action concerns
     * @param  string  $action  e.g. "dose.taken", "stock.refill"
     * @param  Model|null  $subject  the affected row (medication, schedule, dose, alert...)
     * @param  array|null  $details  exact values (never passwords or unneeded data)
     */
    public static function log(
        ?User $user,
        ?int $patientId,
        string $action,
        ?Model $subject = null,
        ?string $description = null,
        ?array $details = null
    ): ActivityLog {
        return ActivityLog::create([
            'user_id' => $user?->id,
            'patient_id' => $patientId,
            'action' => $action,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'description' => $description,
            'details' => $details,
        ]);
    }
}
