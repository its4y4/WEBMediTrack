<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the link table between supervisors and their assigned patients.
     */
    public function up(): void
    {
        Schema::create('supervisor_assignments', function (Blueprint $table) {
            $table->id();

            // Foreign keys: both point to the users table
            $table->foreignId('supervisor_id')
                  ->constrained('users')
                  ->cascadeOnDelete();

            $table->foreignId('patient_id')
                  ->constrained('users')
                  ->cascadeOnDelete();

            // State of the assignment
            $table->enum('status', ['active', 'ended'])
                  ->default('active');

            // Filled automatically with the current date and time
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamp('ended_at')->nullable();

            $table->timestamps();

            // The same supervisor-patient pair can only exist once
            $table->unique(['supervisor_id', 'patient_id']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('supervisor_assignments');
    }
};