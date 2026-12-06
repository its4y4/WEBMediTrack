<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

// One line of the activity journal: who did what, on which data, and when.
// Created only by backend code. Lines are NEVER edited or deleted.
#[Fillable(['user_id', 'patient_id', 'action', 'subject_type', 'subject_id', 'description', 'details'])]
class ActivityLog extends Model
{
    // The table has created_at but no updated_at column
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'details' => 'array',      // JSON in MySQL <-> PHP array
            'created_at' => 'datetime',
        ];
    }

    // Model events: block any change or deletion of an existing line
    protected static function booted(): void
    {
        static::updating(function () {
            throw new \LogicException('Activity log lines cannot be modified.');
        });

        static::deleting(function () {
            throw new \LogicException('Activity log lines cannot be deleted.');
        });
    }
}