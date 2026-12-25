<?php

namespace App\Services;

use App\Models\DoseRecord;
use App\Models\Medication;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * The ONLY place where stock changes.
 * Rule (table 4 + table 8): a StockMovement and current_stock always change together.
 */
class StockService
{
    // Laravel gives us an AlertService automatically (dependency injection)
    public function __construct(private AlertService $alerts)
    {
    }

    /**
     * Record a stock movement and update the medication's current_stock, in one transaction.
     *
     * @param  float  $quantityChange  positive = added, negative = removed (in the medication's stock_unit)
     */
    public function addMovement(
        Medication $medication,
        string $type,
        float $quantityChange,
        ?User $createdBy = null,
        ?DoseRecord $dose = null,
        ?string $note = null,
        ?Carbon $movedAt = null
    ): StockMovement {
        $movement = DB::transaction(function () use ($medication, $type, $quantityChange, $createdBy, $dose, $note, $movedAt) {
            // Lock this medication's row until the transaction ends:
            // a second simultaneous change waits instead of overwriting this one.
            $locked = Medication::whereKey($medication->id)->lockForUpdate()->firstOrFail();

            $movement = new StockMovement([
                'type' => $type,
                'quantity_change' => $quantityChange,
                'moved_at' => $movedAt ?? now(),
                'note' => $note,
            ]);
            $movement->medication_id = $locked->id;
            $movement->dose_record_id = $dose?->id;
            $movement->created_by = $createdBy?->id;
            $movement->save();

            $locked->current_stock = (float) $locked->current_stock + $quantityChange;
            $locked->save();

            return $movement;
        });

        // Update the caller's copy so it shows the new current_stock
        $medication->refresh();

        // Create or resolve the "low stock" alert according to the new stock.
        // A refill that brings the stock back above the threshold closes the alert with who did it.
        $note = $type === StockMovement::TYPE_REFILL && $createdBy !== null
            ? 'Stock réapprovisionné par ' . $createdBy->name
            : null;
        $this->alerts->syncLowStock($medication, $note);

        return $movement;
    }
}