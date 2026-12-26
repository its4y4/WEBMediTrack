<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use NotificationChannels\WebPush\HasPushSubscriptions;

// Fields that can be filled in one go (e.g. User::create([...]) at registration).
// account_status is NOT here on purpose: a form must never be able to change it.
#[Fillable(['name', 'email', 'password', 'role', 'phone', 'language'])]

// Fields never sent in API responses
#[Hidden(['password', 'remember_token'])]
// MustVerifyEmail: an account must confirm its email address before it can log in (AuthController::login)
class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, HasPushSubscriptions;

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

    // ---------- Access helpers (used by the Policies) ----------

    /**
     * Can this user SEE the data of $patient?
     * Yes if: it is me, or I am an ACTIVE tutor of this patient, or an ACTIVELY assigned supervisor.
     */
    public function canViewPatient(User $patient): bool
    {
        if (! $patient->isPatient()) {
            return false;
        }

        if ($this->id === $patient->id) {
            return true;
        }

        if ($this->isTutor()) {
            return $this->accompaniedPatients()->whereKey($patient->id)->exists();
        }

        if ($this->isSupervisor()) {
            return $this->supervisedPatients()->whereKey($patient->id)->exists();
        }

        return false;
    }

    /**
     * Can this user CHANGE a kind of data of $patient?
     * Yes if: it is me (the patient), or I am an ACTIVE tutor who has this permission.
     * Supervisors are read-only: always false.
     *
     * @param  string  $permission  one of CareRelationship::PERMISSIONS (e.g. 'can_manage_medications')
     */
    public function canManagePatientData(User $patient, string $permission): bool
    {
        if (! $patient->isPatient()) {
            return false;
        }

        if ($this->id === $patient->id) {
            return true;
        }

        if (! $this->isTutor() || ! in_array($permission, CareRelationship::PERMISSIONS, true)) {
            return false;
        }

        return CareRelationship::where('patient_id', $patient->id)
            ->where('tutor_id', $this->id)
            ->where('status', CareRelationship::STATUS_ACTIVE)
            ->where($permission, true)
            ->exists();
    }

    // ---------- Model events ----------

    protected static function booted(): void
    {
        // The notifications table has no foreign key (polymorphic link),
        // so MySQL cannot delete them automatically: we do it here.
        static::deleting(function (User $user) {
            $user->notifications()->delete();
            $user->pushSubscriptions()->delete();
        });
    }

    // ---------- Relationships: as a PATIENT ----------

    // Medications owned by this patient (medications.patient_id)
    public function medications(): HasMany
    {
        return $this->hasMany(Medication::class, 'patient_id');
    }

    // Tutors of this patient: ONLY active links (revoked/pending tutors are excluded)
    public function tutors(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'care_relationships', 'patient_id', 'tutor_id')
                    ->wherePivot('status', CareRelationship::STATUS_ACTIVE)
                    ->withTimestamps();
    }

    // Supervisors following this patient: ONLY active assignments
    public function supervisors(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'supervisor_assignments', 'patient_id', 'supervisor_id')
                    ->wherePivot('status', SupervisorAssignment::STATUS_ACTIVE)
                    ->withTimestamps();
    }

    // Alerts concerning this patient
    public function alerts(): HasMany
    {
        return $this->hasMany(Alert::class, 'patient_id');
    }

    // Journal lines ABOUT this patient
    public function patientActivityLogs(): HasMany
    {
        return $this->hasMany(ActivityLog::class, 'patient_id');
    }

    // ---------- Relationships: as a TUTOR ----------

    // Patients this tutor accompanies: ONLY active links
    public function accompaniedPatients(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'care_relationships', 'tutor_id', 'patient_id')
                    ->wherePivot('status', CareRelationship::STATUS_ACTIVE)
                    ->withTimestamps();
    }

    // ---------- Relationships: as a SUPERVISOR ----------

    // Patients assigned to this supervisor: ONLY active assignments
    public function supervisedPatients(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'supervisor_assignments', 'supervisor_id', 'patient_id')
                    ->wherePivot('status', SupervisorAssignment::STATUS_ACTIVE)
                    ->withTimestamps();
    }

    // ---------- Relationships: any user ----------

    // Journal lines of actions DONE BY this user
    public function activityLogs(): HasMany
    {
        return $this->hasMany(ActivityLog::class, 'user_id');
    }
}