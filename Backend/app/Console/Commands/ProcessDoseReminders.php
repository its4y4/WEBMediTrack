<?php

namespace App\Console\Commands;

use App\Services\DoseGenerator;
use App\Services\DoseReminderService;
use Illuminate\Console\Command;

/**
 * php artisan meditrack:process-doses
 * Run automatically every minute by the scheduler (routes/console.php).
 */
class ProcessDoseReminders extends Command
{
    protected $signature = 'meditrack:process-doses';

    protected $description = 'Crée les prises du jour et envoie les rappels, relances et notifications « sans réponse ».';

    public function handle(DoseGenerator $generator, DoseReminderService $reminders): int
    {
        // Today's doses must exist even if the patient never opened the app
        $created = $generator->generateForDate(today());

        $result = $reminders->process(now());

        $this->info(sprintf(
            'Prises créées : %d | rappels : %d | relances : %d | sans réponse : %d | jours précédents clôturés : %d',
            $created,
            $result['reminders'],
            $result['follow_ups'],
            $result['missed'],
            $result['closed_previous_days'],
        ));

        return self::SUCCESS;
    }
}
