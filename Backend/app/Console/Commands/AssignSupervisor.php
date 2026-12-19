<?php

namespace App\Console\Commands;

use App\Models\SupervisorAssignment;
use App\Models\User;
use App\Services\ActivityLogger;
use Illuminate\Console\Command;

/**
 * php artisan meditrack:assign-supervisor salma@meditrack.test fatima@meditrack.test
 * Assigns a patient to a supervisor (or re-activates an ended assignment).
 */
class AssignSupervisor extends Command
{
    protected $signature = 'meditrack:assign-supervisor {supervisor_email} {patient_email}';

    protected $description = 'Affecte un patient à un superviseur.';

    public function handle(): int
    {
        $supervisor = User::where('email', $this->argument('supervisor_email'))->first();
        $patient = User::where('email', $this->argument('patient_email'))->first();

        if (! $supervisor?->isSupervisor() || ! $supervisor->isActive()) {
            $this->error('Aucun compte superviseur actif avec cet e-mail.');

            return self::FAILURE;
        }

        if (! $patient?->isPatient() || ! $patient->isActive()) {
            $this->error('Aucun compte patient actif avec cet e-mail.');

            return self::FAILURE;
        }

        $assignment = SupervisorAssignment::firstOrNew([
            'supervisor_id' => $supervisor->id,
            'patient_id' => $patient->id,
        ]);

        if ($assignment->exists && $assignment->isActive()) {
            $this->info('Ce patient est déjà affecté à ce superviseur.');

            return self::SUCCESS;
        }

        $assignment->status = SupervisorAssignment::STATUS_ACTIVE;
        $assignment->assigned_at = now();
        $assignment->ended_at = null;
        $assignment->save();

        ActivityLogger::log(
            null, // done by the administrator from the terminal
            $patient->id,
            'supervisor.assigned',
            $assignment,
            "Patient affecté au superviseur {$supervisor->name}",
            ['supervisor_id' => $supervisor->id]
        );

        $this->info("{$patient->name} est maintenant suivi(e) par {$supervisor->name}.");

        return self::SUCCESS;
    }
}
