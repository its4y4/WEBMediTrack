<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the link table between patients and their tutors.
     */
    public function up(): void
    {
        Schema::create('care_relationships', function (Blueprint $table) {
            $table->id();

            // Foreign keys: both point to the users table
            $table->foreignId('patient_id')
                  ->constrained('users')
                  ->cascadeOnDelete();

            $table->foreignId('tutor_id')
                  ->constrained('users')
                  ->cascadeOnDelete();

            // Permissions granted by the patient (all "no" by default)
            $table->boolean('can_confirm_doses')->default(false);
            $table->boolean('can_manage_medications')->default(false);
            $table->boolean('can_manage_treatments')->default(false);
            $table->boolean('can_manage_stock')->default(false);

            // State of the relationship
            $table->enum('status', ['pending', 'active', 'revoked'])
                  ->default('pending');

            $table->timestamp('authorized_at')->nullable();
            $table->timestamp('revoked_at')->nullable();

            $table->timestamps();

            // The same patient-tutor pair can only exist once
            $table->unique(['patient_id', 'tutor_id']);
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('care_relationships');
    }
};