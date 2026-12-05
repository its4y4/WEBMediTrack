<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table of each patient's personal medications.
     */
    public function up(): void
    {
        Schema::create('medications', function (Blueprint $table) {
            $table->id();

            // Owner of the medication (a patient account)
            $table->foreignId('patient_id')
                  ->constrained('users')
                  ->cascadeOnDelete();
            
            // Who added it: the patient or a tutor (stays even if that account is deleted)
            $table->foreignId('created_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();
                  
            // Description of the medication
            $table->string('name', 150);
            $table->string('form', 50)->nullable();      // e.g. comprimé, sirop
            $table->string('dosage', 50)->nullable();    // e.g. 500 mg
            $table->string('stock_unit', 30);            // e.g. comprimé, ml

            // Stock: decimal(8,2) allows values like 24.50
            $table->decimal('minimum_threshold', 8, 2)->default(0);
            $table->decimal('current_stock', 8, 2)->default(0); // updated ONLY with stock_movements

            // Deactivate instead of deleting, to keep the history
            $table->enum('status', ['active', 'inactive'])->default('active');

            $table->text('notes')->nullable();

            $table->timestamps();
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('medications');
    }
};