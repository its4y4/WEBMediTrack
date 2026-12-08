<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// One planned dose and what happened to it.
// NOT fillable on purpose:
//  - status, confirmed_at, confirmed_by : changed only by the "confirm / skip" actions
//  - reminder_sent_at, follow_up_sent_at, tutor_notified_at : only by the reminder system
#[Fillable(['scheduled_at', 'planned_quantity', 'note'])]
class DoseRecord extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_TAKEN = 'taken';
    public const STATUS_SKIPPED = 'skipped';
    public const STATUS_MISSED = 'missed';

    // A dose confirmed more than this many minutes after scheduled_at is "late"
    public const LATE_TOLERANCE_MINUTES = 30;

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'planned_quantity' => 'decimal:2',
            'confirmed_at' => 'datetime',
            'reminder_sent_at' => 'datetime',
            'follow_up_sent_at' => 'datetime',
            'tutor_notified_at' => 'datetime',
        ];
    }

    public function isPending(): bool
    {
        return $this->status === self::STATUS_PENDING;
    }

    public function isTaken(): bool
    {
        return $this->status === self::STATUS_TAKEN;
    }

    // Derived value (/isLate in the UML): calculated, never stored
    public function isLate(): bool
    {
        if ($this->confirmed_at === null) {
            return false;
        }

        $limit = $this->scheduled_at->copy()->addMinutes(self::LATE_TOLERANCE_MINUTES);

        return $this->confirmed_at->greaterThan($limit);
    }

    // ---------- Relationships ----------

    // The schedule this dose comes from
    public function treatmentSchedule(): BelongsTo
    {
        return $this->belongsTo(TreatmentSchedule::class);
    }

    // The user (patient or tutor) who answered
    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }

    // Stock movements caused by this dose ("intake", and "reversal" if cancelled)
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    // Alerts linked to this dose
    public function alerts(): HasMany
    {
        return $this->hasMany(Alert::class);
    }
}