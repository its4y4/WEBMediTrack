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
