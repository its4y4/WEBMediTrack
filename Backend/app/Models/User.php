<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

// Fields that can be filled in one go (e.g. User::create([...]) at registration).
// account_status is NOT here on purpose: a form must never be able to change it.
#[Fillable(['name', 'email', 'password', 'role', 'phone', 'language'])]

// Fields never sent in API responses
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    // ---------- Allowed values (same as the enums in the migration) ----------

    public const ROLE_PATIENT = 'patient';
    public const ROLE_TUTOR = 'tutor';
    public const ROLE_SUPERVISOR = 'supervisor';

    public const STATUS_ACTIVE = 'active';
    public const STATUS_DISABLED = 'disabled';

    /**
     * Default values for a new user (same as the database defaults),
     * so they are known in PHP right after User::create().
     */
    protected $attributes = [
        'role' => self::ROLE_PATIENT,
        'language' => 'fr',
        'account_status' => self::STATUS_ACTIVE,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed', // automatically hashes the password when it is set
        ];
    }

    // ---------- Role helpers ----------

    public function isPatient(): bool
    {
        return $this->role === self::ROLE_PATIENT;
    }

    public function isTutor(): bool
    {
        return $this->role === self::ROLE_TUTOR;
    }

    public function isSupervisor(): bool
    {
        return $this->role === self::ROLE_SUPERVISOR;
    }

    public function isActive(): bool
    {
        return $this->account_status === self::STATUS_ACTIVE;
    }

    // ---------- Relationships (as a patient) ----------

    // Medications owned by this patient (medications.patient_id)
    public function medications(): HasMany
    {
        return $this->hasMany(Medication::class, 'patient_id');
    }
}