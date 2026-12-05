<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table storing each planned dose and what happened to it.
     */
    public function up(): void
    {
        Schema::create('dose_records', function (Blueprint $table) {
            $table->id();

            // The schedule this dose comes from
            $table->foreignId('treatment_schedule_id')
                  ->constrained('treatment_schedules')
                  ->cascadeOnDelete();

            // When the dose is planned, and how much (copied from the schedule)
            $table->dateTime('scheduled_at');
            $table->decimal('planned_quantity', 8, 2);

            // What happened: only a user action can set "taken"
            $table->enum('status', ['pending', 'taken', 'skipped', 'missed'])
                  ->default('pending');

            // Answer: real time and who answered (patient or tutor)
            $table->dateTime('confirmed_at')->nullable();
            $table->foreignId('confirmed_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();

            $table->string('note', 255)->nullable();

            // Reminder tracking: prevents sending the same reminder twice
            $table->dateTime('reminder_sent_at')->nullable();
            $table->dateTime('follow_up_sent_at')->nullable();
            $table->dateTime('tutor_notified_at')->nullable();

            $table->timestamps();

            // One dose per schedule per date-time: no duplicates possible
            $table->unique(['treatment_schedule_id', 'scheduled_at']);

            // Speeds up "find pending doses that are due"
            $table->index(['status', 'scheduled_at']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('dose_records');
    }
};