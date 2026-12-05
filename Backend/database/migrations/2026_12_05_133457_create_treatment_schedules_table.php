<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table describing how and when a medication must be taken.
     */
    public function up(): void
    {
        Schema::create('treatment_schedules', function (Blueprint $table) {
            $table->id();

            // The medication this schedule is for (the patient is found through it)
            $table->foreignId('medication_id')
                  ->constrained('medications')
                  ->cascadeOnDelete();

            // Who created the schedule: the patient or a tutor
            $table->foreignId('created_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();

            // Period of the treatment (end_date empty = ongoing)
            $table->date('start_date');
            $table->date('end_date')->nullable();

            // Quantity per intake, in the medication's stock_unit (e.g. 1 comprimé)
            $table->decimal('quantity_per_dose', 8, 2);

            // Repeat every N days, counted from start_date (1 = every day)
            $table->unsignedTinyInteger('interval_days')->default(1);

            // Practical instructions, e.g. "après le repas"
            $table->string('instructions', 255)->nullable();

            $table->enum('status', ['active', 'ended'])->default('active');

            $table->timestamps();
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('treatment_schedules');
    }
};
