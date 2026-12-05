<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table of daily intake times for each treatment schedule.
     */
    public function up(): void
    {
        Schema::create('schedule_times', function (Blueprint $table) {
            $table->id();

            // The schedule this time belongs to
            $table->foreignId('treatment_schedule_id')
                  ->constrained('treatment_schedules')
                  ->cascadeOnDelete();

            // Time of day for the intake, e.g. 08:00:00
            $table->time('intake_time');

            $table->timestamps();

            // A schedule cannot have the same time twice
            $table->unique(['treatment_schedule_id', 'intake_time']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('schedule_times');
    }
};
