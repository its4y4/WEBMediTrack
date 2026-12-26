<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Medication;
use App\Models\StockMovement;
use App\Notifications\PatientDataChangedNotification;
use App\Services\ActivityLogger;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Collection;

class StockController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $medicaments = DB::table('medications')
            ->where('patient_id', $request->user()->id)
            ->where('status', 'active')
            ->orderBy('name')
            ->get(['id', 'name', 'dosage', 'current_stock', 'stock_unit', 'minimum_threshold'])
            ->map(function ($medicament) {
                $medicament->stock_low = (float) $medicament->current_stock
                    <= (float) $medicament->minimum_threshold;

                return $medicament;
            });
        $this->ajouterAutonomie($medicaments);

        return response()->json(['data' => $medicaments]);
    }
    /**
     * POST /api/stock/{medication}/refill : add a box.
     * Who: the patient, or a tutor with "can_manage_stock" (MedicationPolicy::manageStock).
     * The change goes through StockService (movement + current_stock + low-stock alert, together).
     */
    public function refill(Request $request, Medication $medication, StockService $stock): JsonResponse
    {
        Gate::authorize('manageStock', $medication);

        abort_unless($medication->isActive(), 409, 'Ce médicament est retiré : réactive-le avant d’ajouter du stock.');

        $donnees = $request->validate([
            'quantity' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,999999.99'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $quantite = (float) $donnees['quantity'];

        abort_if(
            (float) $medication->current_stock + $quantite > 999999.99,
            409,
            'Cette quantité porterait le stock au-delà de sa limite.'
        );

        $utilisateur = $request->user();

        $stock->addMovement(
            $medication,
            StockMovement::TYPE_REFILL,
            $quantite,
            $utilisateur,
            null,
            $donnees['note'] ?? 'Nouvelle boîte'
        );

        ActivityLogger::log(
            $utilisateur,
            $medication->patient_id,
            'stock.refill',
            $medication,
            sprintf('Stock ajouté : %s (+%s %s)', $medication->name, $quantite + 0, $medication->stock_unit),
            ['quantity' => $quantite, 'new_stock' => (float) $medication->current_stock]
        );

        // Added by a tutor: the patient is told in the bell (generic browser push, no detail)
        PatientDataChangedNotification::sendIfByOther(
            $utilisateur,
            $medication->patient_id,
            'stock.refill',
            sprintf('+%s %s de %s', $quantite + 0, $medication->stock_unit, trim($medication->name . ' ' . ($medication->dosage ?? '')))
        );

        // Same format as before, so the "Mes médicaments" page keeps working
        $fiche = (object) [
            'id' => $medication->id,
            'current_stock' => (float) $medication->current_stock,
            'minimum_threshold' => (float) $medication->minimum_threshold,
            'stock_low' => $medication->isLowStock(),
            'is_low_stock' => $medication->isLowStock(),
        ];
        $this->ajouterAutonomie(collect([$fiche]));

        return response()->json(['data' => $fiche]);
    }

    /**
     * GET /api/stock/{medication}/movements : stock history of one medication.
     * Who: anyone allowed to SEE the medication (patient, active tutor, assigned supervisor).
     */
    public function movements(Medication $medication): JsonResponse
    {
        Gate::authorize('view', $medication);

        $fiche = (object) $medication->only(['id', 'name', 'dosage', 'stock_unit', 'current_stock', 'minimum_threshold']);
        $this->ajouterAutonomie(collect([$fiche]));

        // added_by: the name of whoever recorded it, only when it is NOT the patient (e.g. a tutor)
        $mouvements = DB::table('stock_movements')
            ->leftJoin('users', 'users.id', '=', 'stock_movements.created_by')
            ->where('stock_movements.medication_id', $medication->id)
            ->orderByDesc('stock_movements.moved_at')
            ->orderByDesc('stock_movements.id')
            ->select([
                'stock_movements.id',
                'stock_movements.type',
                'stock_movements.quantity_change',
                'stock_movements.moved_at',
            ])
            ->selectRaw('CASE WHEN stock_movements.created_by <> ? THEN users.name END as added_by', [$medication->patient_id])
            ->paginate(10);

        return response()->json([
            'medication' => $fiche,
            'movements' => $mouvements,
        ]);
    }

    private function ajouterAutonomie(Collection $medicaments): void
{
    $date = today()->toDateString();

    $consommations = DB::table('treatment_schedules')
        ->join(
            'schedule_times',
            'schedule_times.treatment_schedule_id',
            '=',
            'treatment_schedules.id'
        )
        ->whereIn('treatment_schedules.medication_id', $medicaments->pluck('id'))
        ->where('treatment_schedules.status', 'active')
        ->where('treatment_schedules.start_date', '<=', $date)
        ->where(function ($requete) use ($date) {
            $requete->whereNull('treatment_schedules.end_date')
                ->orWhere('treatment_schedules.end_date', '>=', $date);
        })
        ->where('treatment_schedules.interval_days', '>', 0)
        ->where('treatment_schedules.quantity_per_dose', '>', 0)
        ->select('treatment_schedules.medication_id')
        ->selectRaw(
            'SUM(treatment_schedules.quantity_per_dose / treatment_schedules.interval_days) as consommation'
        )
        ->groupBy('treatment_schedules.medication_id')
        ->get()
        ->pluck('consommation', 'medication_id');

    foreach ($medicaments as $medicament) {
        $quantiteParJour = (float) $consommations->get($medicament->id, 0);

        $medicament->estimated_days = $quantiteParJour > 0
            ? round((float) $medicament->current_stock / $quantiteParJour, 1)
            : null;
    }
}
}
