<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // on ajoute les colonnes de l'application à la table users (migration)
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Exiger les roles des utilisateurs
            $table->enum('role', ['patient', 'tutor', 'supervisor'])
                  ->default('patient')
                  ->after('email');

            // num télephone optionnel
            $table->string('phone', 20)->nullable()->after('role');

            // langue french/arabic
            $table->enum('language', ['fr', 'ar'])
                  ->default('fr')
                  ->after('phone');

            // allows disabling an account without deleting it
            $table->enum('account_status', ['active', 'disabled'])
                  ->default('active')
                  ->after('language');
        });
    }

    /**
     * undo the changes (used by php artisan migrate:rollback).
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['role', 'phone', 'language', 'account_status']);
        });
    }
};