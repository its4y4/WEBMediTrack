<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Data only (no column change): "Ajouter et modifier ses médicaments" now
 * includes "Ajouter du stock" (see CareRelationship::booted). Existing links
 * that already allow managing medications get the stock permission too.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('care_relationships')
            ->where('can_manage_medications', true)
            ->update(['can_manage_stock' => true]);
    }

    public function down(): void
    {
        // Nothing to undo safely: we cannot know which links had it before.
    }
};
