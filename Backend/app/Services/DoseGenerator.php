<?php

namespace App\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Creates the planned doses (dose_records) of a day from the active treatment schedules.
 * Used by the reminder engine (every patient) and by the patient's dashboard (one patient).
 * Safe to run many times: the unique rule (schedule, scheduled_at) prevents duplicates.
 */
class DoseGenerator
{
    /**
     * @return int number of doses created
     */
    public function generateForDate(Carbon $date, ?int $patientId = null): int
    {
        $day = $date->toDateString();
        $now = now();

        $times = DB::table('treatment_schedules')
            ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
            ->join('users', 'users.id', '=', 'medications.patient_id')
            ->join('schedule_times', 'schedule_times.treatment_schedule_id', '=', 'treatment_schedules.id')
            ->when($patientId !== null, fn ($query) => $query->where('medications.patient_id', $patientId))
            ->where('users.account_status', 'active')
            ->where('medications.status', 'active')
            ->where('treatment_schedules.status', 'active')
            ->where('treatment_schedules.start_date', '<=', $day)
            ->where(function ($query) use ($day) {
                $query->whereNull('treatment_schedules.end_date')
                    ->orWhere('treatment_schedules.end_date', '>=', $day);
            })
            // "every N days" counted from the start date
            ->whereRaw(
                'MOD(DATEDIFF(?, treatment_schedules.start_date), treatment_schedules.interval_days) = 0',
                [$day]
            )
            ->get([
                'treatment_schedules.id as treatment_schedule_id',
                'treatment_schedules.quantity_per_dose',
                'schedule_times.intake_time',
            ]);

        if ($times->isEmpty()) {
            return 0;
        }

        $doses = $times->map(fn ($time) => [
            'treatment_schedule_id' => $time->treatment_schedule_id,
            'scheduled_at' => $day . ' ' . $time->intake_time,
            'planned_quantity' => $time->quantity_per_dose, // snapshot of the dose at that time
            'status' => 'pending',
            'created_at' => $now,
            'updated_at' => $now,
        ])->all();

        // Existing doses are ignored thanks to the unique rule
        return DB::table('dose_records')->insertOrIgnore($doses);
    }
}
