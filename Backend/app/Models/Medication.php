<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// A patient's personal medication.
// NOT fillable on purpose:
//  - patient_id, created_by : set by the backend, never from a form
//  - current_stock          : changes ONLY together with a StockMovement
//  - status                 : changed by the "deactivate" action
#[Fillable(['name', 'form', 'dosage', 'stock_unit', 'minimum_threshold', 'threshold_mode', 'alert_days', 'notes'])]
class Medication extends Model
{
    public const STATUS_ACTIVE = 'active';
    public const STATUS_INACTIVE = 'inactive';

    // Low-stock threshold: typed by the patient, or computed from the treatments (SeuilAutomatique)
    public const THRESHOLD_MANUAL = 'manual';
    public const THRESHOLD_AUTO = 'auto';

    protected function casts(): array
    {
        return [
            'minimum_threshold' => 'decimal:2',
            'current_stock' => 'decimal:2',
            'alert_days' => 'integer',
        ];
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE;
    }

    // True when the stock has reached the minimum threshold (used for low-stock alerts)
    public function isLowStock(): bool
    {
        return (float) $this->current_stock <= (float) $this->minimum_threshold;
    }

    /**
     * Estimated number of days the current stock will last ("Autonomie estimée").
     * = stock / quantity taken per day by the treatments active today.
     * null when it cannot be estimated (no active treatment).
     */
    public function estimatedDaysLeft(): ?float
    {
        $today = today()->toDateString();

        $perDay = $this->treatmentSchedules()
            ->where('status', TreatmentSchedule::STATUS_ACTIVE)
            ->where('start_date', '<=', $today)
            ->where(fn ($query) => $query->whereNull('end_date')->orWhere('end_date', '>=', $today))
            ->withCount('scheduleTimes')
            ->get()
            ->sum(fn (TreatmentSchedule $schedule) => $schedule->interval_days > 0
                ? (float) $schedule->quantity_per_dose * $schedule->schedule_times_count / $schedule->interval_days
                : 0);

        if ($perDay <= 0) {
            return null;
        }

        // A negative stock ("to correct") means no days left
        return round(max((float) $this->current_stock, 0) / $perDay, 1);
    }

    // ---------- Relationships ----------

    // The patient who owns this medication
    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    // The user (patient or tutor) who added it
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    // Its treatment schedules over time
    public function treatmentSchedules(): HasMany
    {
        return $this->hasMany(TreatmentSchedule::class);
    }

    // Its full stock history
    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    // Alerts linked to this medication
    public function alerts(): HasMany
    {
        return $this->hasMany(Alert::class);
    }
}