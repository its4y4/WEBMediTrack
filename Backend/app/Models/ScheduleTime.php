<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// One intake time (e.g. "08:00:00") of a treatment schedule.
// treatment_schedule_id is set by the backend when the time is added to a schedule.
#[Fillable(['intake_time'])]
class ScheduleTime extends Model
{
    // No cast needed: intake_time stays a simple text like "08:00:00"

    // ---------- Relationships ----------

    // The schedule this time belongs to
    public function treatmentSchedule(): BelongsTo
    {
        return $this->belongsTo(TreatmentSchedule::class);
    }
}