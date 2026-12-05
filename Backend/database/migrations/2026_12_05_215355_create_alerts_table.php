<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table of situations that need follow-up (missed doses, low stock...).
     */
    public function up(): void
    {
        Schema::create('alerts', function (Blueprint $table) {
            $table->id();

            // The patient concerned (always filled, for fast supervisor searches)
            $table->foreignId('patient_id')
                  ->constrained('users')
                  ->cascadeOnDelete();

            // What the alert is about (optional depending on the type)
            $table->foreignId('medication_id')
                  ->nullable()
                  ->constrained('medications')
                  ->nullOnDelete();

            $table->foreignId('dose_record_id')
                  ->nullable()
                  ->constrained('dose_records')
                  ->nullOnDelete();

            // Kind of alert, urgency of follow-up, and follow-up state
            $table->enum('type', ['missed_dose', 'low_stock', 'repeated_missed_doses']);
            $table->enum('severity', ['info', 'warning', 'critical'])->default('warning');
            $table->enum('status', ['new', 'reviewed', 'resolved'])->default('new');

            // Short neutral message to display (never a medical judgment)
            $table->string('message', 255);

            // Supervisor review
            $table->text('review_comment')->nullable();
            $table->foreignId('reviewed_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();
            $table->dateTime('reviewed_at')->nullable();

            $table->dateTime('resolved_at')->nullable();

            $table->timestamps();

            // Only one alert of each type per dose (e.g. one "missed_dose")
            $table->unique(['dose_record_id', 'type']);

            // Speeds up "open alerts of my patients"
            $table->index(['patient_id', 'status']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('alerts');
    }
};
