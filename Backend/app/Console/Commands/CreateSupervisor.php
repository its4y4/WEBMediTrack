<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * php artisan meditrack:create-supervisor salma@meditrack.test "Salma Idrissi"
 * Supervisors cannot register themselves: the administrator creates them here.
 * The password is typed hidden, never written in the command line.
 */
class CreateSupervisor extends Command
{
    protected $signature = 'meditrack:create-supervisor {email} {name}';

    protected $description = 'Crée un compte superviseur (mot de passe saisi de façon masquée).';

    public function handle(): int
    {
        $data = [
            'email' => $this->argument('email'),
            'name' => $this->argument('name'),
            'password' => $this->secret('Mot de passe (8 caractères minimum)'),
        ];
        $data['password_confirmation'] = $this->secret('Confirmez le mot de passe');

        $validator = Validator::make($data, [
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'name' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $user = User::create([
            'email' => $data['email'],
            'name' => $data['name'],
            'password' => $data['password'], // hashed by the "hashed" cast
            'role' => User::ROLE_SUPERVISOR,
        ]);

        // Created by the administrator, who checked the address: no confirmation email needed
        $user->markEmailAsVerified();

        $this->info("Superviseur créé : {$user->name} (id {$user->id}).");

        return self::SUCCESS;
    }
}
