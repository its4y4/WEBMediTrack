<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// MediTrack reminder engine: every minute, create today's doses and send
// reminders / follow-ups / "Sans réponse" notifications.
// Needs the scheduler to run: "php artisan schedule:work" (keep that terminal open).
Schedule::command('meditrack:process-doses')
    ->everyMinute()
    ->withoutOverlapping();

// Automatic low-stock thresholds: "the next X days" move forward every day,
// so medications in automatic mode are recomputed each night (also: php artisan meditrack:recompute-thresholds).
Artisan::command('meditrack:recompute-thresholds', function (\App\Services\SeuilAutomatique $seuils) {
    $this->info($seuils->recalculerTout() . ' médicament(s) en seuil automatique recalculé(s).');
})->purpose('Recompute the automatic low-stock thresholds');

Schedule::command('meditrack:recompute-thresholds')
    ->dailyAt('00:10')
    ->withoutOverlapping();
