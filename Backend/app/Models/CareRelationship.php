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

    // The permissions a patient can grant to a tutor (= the boolean columns)
    public const PERM_CONFIRM_DOSES = 'can_confirm_doses';
    public const PERM_MANAGE_MEDICATIONS = 'can_manage_medications';
    public const PERM_MANAGE_TREATMENTS = 'can_manage_treatments';
    public const PERM_MANAGE_STOCK = 'can_manage_stock';

    public const PERMISSIONS = [
        self::PERM_CONFIRM_DOSES,
        self::PERM_MANAGE_MEDICATIONS,
        self::PERM_MANAGE_TREATMENTS,
        self::PERM_MANAGE_STOCK,
    ];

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

    /**
     * "Ajouter et modifier ses médicaments" INCLUDES "Ajouter du stock":
     * someone who may edit a medication may obviously record a new box.
     * Enforced here, on every save, so every check in the app stays simple.
     * ("Ajouter du stock" alone remains possible: a lighter permission.)
     */
    protected static function booted(): void
    {
        static::saving(function (CareRelationship $link) {
            if ($link->can_manage_medications) {
                $link->can_manage_stock = true;
            }
        });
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