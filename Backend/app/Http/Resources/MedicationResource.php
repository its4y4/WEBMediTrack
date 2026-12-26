<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Exactly what React receives for one medication (nothing more).
 */
class MedicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'form' => $this->form,
            'dosage' => $this->dosage,
            'stock_unit' => $this->stock_unit,
            'minimum_threshold' => (float) $this->minimum_threshold,
            'threshold_mode' => $this->threshold_mode ?? 'manual',
            'alert_days' => $this->alert_days,
            // What the automatic threshold would be for common choices (lets the form preview it)
            'threshold_preview' => $this->when(
                $request->isMethod('GET'),
                fn () => collect([3, 7, 14, 30])->mapWithKeys(fn ($jours) => [
                    $jours => ceil(app(\App\Services\SeuilAutomatique::class)->besoin($this->resource, $jours)),
                ])
            ),
            'current_stock' => (float) $this->current_stock,
            'is_low_stock' => $this->isLowStock(),
            'estimated_days' => $this->estimatedDaysLeft(),
            'needs_stock_correction' => (float) $this->current_stock < 0, // a dose was recorded with too little stock
            'status' => $this->status,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}