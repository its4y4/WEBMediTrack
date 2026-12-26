<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * DATA migration (no table or column changes).
 *
 * From now on an account must confirm its email before logging in.
 * Accounts that already exist were created before this rule: we mark them
 * as confirmed so nobody (team, demo accounts) gets locked out.
 * New accounts created after this migration must click the link in their email.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')
            ->whereNull('email_verified_at')
            ->update(['email_verified_at' => now()]);
    }

    public function down(): void
    {
        // Nothing to undo: we cannot know which accounts were confirmed by this migration
    }
};
