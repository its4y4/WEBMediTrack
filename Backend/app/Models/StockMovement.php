<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// One stock change. Movements are NEVER edited or deleted:
// a mistake is fixed by adding a "reversal" or "correction" movement.
// medication_id, dose_record_id and created_by are set by the backend.
#[Fillable(['type', 'quantity_change', 'moved_at', 'note'])]
class StockMovement extends Model
{
    public const TYPE_INITIAL = 'initial';
    public const TYPE_REFILL = 'refill';
    public const TYPE_INTAKE = 'intake';
    public const TYPE_REVERSAL = 'reversal';
    public const TYPE_CORRECTION = 'correction';

    protected function casts(): array
    {
        return [
            'quantity_change' => 'decimal:2',
            'moved_at' => 'datetime',
        ];
    }

    // Model events: block any change or deletion of an existing movement
    protected static function booted(): void
    {
        static::updating(function () {
            throw new \LogicException('Stock movements cannot be modified. Add a correction movement instead.');
        });

        static::deleting(function () {
            throw new \LogicException('Stock movements cannot be deleted. Add a correction movement instead.');
        });
    }

    // ---------- Relationships ----------

    // The medication whose stock changed
    public function medication(): BelongsTo
    {
        return $this->belongsTo(Medication::class);
    }

    // The dose that caused it (only for "intake" and "reversal")
    public function doseRecord(): BelongsTo
    {
        return $this->belongsTo(DoseRecord::class);
    }

    // The user who recorded it (empty = done automatically by the system)
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}