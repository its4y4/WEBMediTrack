<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Link between a patient and a tutor, with the permissions the patient grants.
// status, authorized_at and revoked_at are changed only by "authorize" / "revoke" actions.
#[Fillable([
    'patient_id',
    'tutor_id',
    'can_confirm_doses',
    'can_manage_medications',
    'can_manage_treatments',
    'can_manage_stock',
])]
class CareRelationship extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_ACTIVE = 'active';
    public const STATUS_REVOKED = 'revoked';

    protected function casts(): array
    {
        return [
            'can_confirm_doses' => 'boolean',
            'can_manage_medications' => 'boolean',
            'can_manage_treatments' => 'boolean',
            'can_manage_stock' => 'boolean',
            'authorized_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function isActive(): bool
    {
        return $this->status === self::STATUS_ACTIVE;
    }

    // ---------- Relationships ----------

    // The patient who grants access
    public function patient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'patient_id');
    }

    // The tutor who receives access
    public function tutor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'tutor_id');
    }
}