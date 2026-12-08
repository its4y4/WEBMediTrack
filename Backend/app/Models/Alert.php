<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// A situation that needs follow-up. Alerts are created ONLY by the system.
// status, review_comment, reviewed_by, reviewed_at and resolved_at are changed
// only by the supervisor's "review" action or by automatic resolution.
#[Fillable(['patient_id', 'medication_id', 'dose_record_id', 'type', 'severity', 'message'])]
class Alert extends Model
{
    public const TYPE_MISSED_DOSE = 'missed_dose';
    public const TYPE_LOW_STOCK = 'low_stock';
    public const TYPE_REPEATED_MISSED_DOSES = 'repeated_missed_doses';

    public const SEVERITY_INFO = 'info';
    public const SEVERITY_WARNING = 'warning';
    public const SEVERITY_CRITICAL = 'critical';

    public const STATUS_NEW = 'new';
    public const STATUS_REVIEWED = 'reviewed';
    public const STATUS_RESOLVED = 'resolved';

    protected function casts(): array
    {
        return [
            'reviewed_at' => 'datetime',
            'resolved_at' => 'datetime',
        ];
    }

    // An alert is "open" until it is resolved
    public function isOpen(): bool
    {
        return $this->status !== self::STATUS_RESOLVED;
    }

    // ---------- Relationships ----------

    // The patient concerned
    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    // The medication concerned (if any)
    public function medication(): BelongsTo
    {
        return $this->belongsTo(Medication::class);
    }

    // The dose concerned (only for "missed_dose")
    public function doseRecord(): BelongsTo
    {
        return $this->belongsTo(DoseRecord::class);
    }

    // The supervisor who reviewed it
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}