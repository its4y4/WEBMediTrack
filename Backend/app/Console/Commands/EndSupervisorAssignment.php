<?php

namespace App\Console\Commands;

use App\Models\SupervisorAssignment;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Console\Command;

/**
 * php artisan meditrack:end-supervision salma@meditrack.test fatima@meditrack.test
 * Ends an assignment: the supervisor loses access at once (the row is kept for history).
 */
class EndSupervisorAssignment extends Command
{
    protected $signature = 'meditrack:end-supervision {supervisor_email} {patient_email}';

    protected $description = 'Met fin à l’affectation d’un patient à un superviseur.';

    public function handle(): int
    {
        $supervisor = User::where('email', $this->argument('supervisor_email'))->first();
        $patient = User::where('email', $this->argument('patient_email'))->first();

        $assignment = ($supervisor && $patient)
            ? SupervisorAssignment::where('supervisor_id', $supervisor->id)
                ->where('patient_id', $patient->id)
                ->where('status', SupervisorAssignment::STATUS_ACTIVE)
                ->first()
            : null;

        if ($assignment === null) {
            $this->error('Aucune affectation active entre ces deux comptes.');

            return self::FAILURE;
        }

        $assignment->status = SupervisorAssignment::STATUS_ENDED;
        $assignment->ended_at = now();
        $assignment->save();

        ActivityLogger::log(
            null,
            $patient->id,
            'supervisor.ended',
            $assignment,
            "Fin du suivi par le superviseur {$supervisor->name}",
            ['supervisor_id' => $supervisor->id]
        );

        $this->info("{$supervisor->name} ne suit plus {$patient->name}.");

        return self::SUCCESS;
    }
}
