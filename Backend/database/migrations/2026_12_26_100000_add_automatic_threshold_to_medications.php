<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Automatic low-stock threshold (approved: option B).
 *
 * threshold_mode : 'manual' (the patient types the threshold, as before) or
 *                  'auto'   (Laravel computes it from the treatments, see SeuilAutomatique)
 * alert_days     : in 'auto' mode, "warn me X days before I run out"
 *
 * Existing medications become 'manual': nothing changes for them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('medications', function (Blueprint $table) {
            $table->string('threshold_mode', 10)->default('manual')->after('minimum_threshold');
            $table->unsignedTinyInteger('alert_days')->nullable()->after('threshold_mode');
        });
    }

    public function down(): void
    {
        Schema::table('medications', function (Blueprint $table) {
            $table->dropColumn(['threshold_mode', 'alert_days']);
        });
    }
};
