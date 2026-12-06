<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// How and when a medication must be taken.
// medication_id and created_by are set by the backend; status by the "end" action.
#[Fillable(['start_date', 'end_date', 'quantity_per_dose', 'interval_days', 'instructions'])]
class TreatmentSchedule extends Model
{
    public const STATUS_ACTIVE = 'active';
    public const STATUS_ENDED = 'ended';

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'quantity_per_dose' => 'decimal:2',
            'interval_days' => 'integer',
        ];
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE;
    }

    // ---------- Relationships ----------

    // The medication this schedule is for
    public function medication(): BelongsTo
    {
        return $this->belongsTo(Medication::class);
    }

    // The user (patient or tutor) who created it
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    // Its daily intake times, always sorted (08:00 before 20:00)
    public function scheduleTimes(): HasMany
    {
        return $this->hasMany(ScheduleTime::class)->orderBy('intake_time');
    }

    // The planned doses generated from this schedule
    public function doseRecords(): HasMany
    {
        return $this->hasMany(DoseRecord::class);
    }
}