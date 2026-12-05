<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the table recording every stock change (never edited, never deleted).
     */
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();

            // Whose stock changes
            $table->foreignId('medication_id')
                  ->constrained('medications')
                  ->cascadeOnDelete();

            // The dose that caused it (only for "intake" and "reversal")
            $table->foreignId('dose_record_id')
                  ->nullable()
                  ->constrained('dose_records')
                  ->nullOnDelete();

            // Why the stock changed
            $table->enum('type', ['initial', 'refill', 'intake', 'reversal', 'correction']);

            // Positive = added, negative = removed (in the medication's stock_unit)
            $table->decimal('quantity_change', 8, 2);

            // When it really happened (defaults to now)
            $table->dateTime('moved_at')->useCurrent();

            // Who recorded it (empty = automatic, done by the system)
            $table->foreignId('created_by')
                  ->nullable()
                  ->constrained('users')
                  ->nullOnDelete();

            $table->string('note', 255)->nullable();

            $table->timestamps();
        });
    }

    /**
     * Undo: delete the table.
     */
    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};