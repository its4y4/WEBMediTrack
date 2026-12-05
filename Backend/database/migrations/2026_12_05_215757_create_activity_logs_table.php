<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the activity journal: who did what, on which data, and when.
     * Lines are only added, never edited or deleted.
     */
    public function up(): void
    {
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id();

            // Who did the action (empty = done automatically by the system)
            $table->foreignId('user_id')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();

            // Which patient the action concerns
            $table->foreignId('patient_id')
                  ->nullable()
                  ->constrained('users')
                  ->cascadeOnDelete();

            // What was done, e.g. "medication.updated"
            $table->string('action', 100);

            // Which row was affected (subject_type + subject_id)
            $table->nullableMorphs('subject');

            // Readable sentence + exact before/after values
            $table->string('description', 255)->nullable();
            $table->json('details')->nullable();

            // When it happened (no updated_at: a log line is never edited)
            $table->timestamp('created_at')->useCurrent();

            // Speeds up "journal of patient X, newest first"
            $table->index(['patient_id', 'created_at']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};