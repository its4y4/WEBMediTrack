<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
    public function refill(Request $request, int $id): JsonResponse
    {
    $patient = $request->user();
    $role = strtolower((string) $patient->getRawOriginal('role'));
    abort_unless($role === 'patient', 403, 'Cette action est réservée aux patients.');

    $donnees = $request->validate([
        'quantity' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,999999.99'],
    ]);

    $quantite = (string) $donnees['quantity'];

    $stock = DB::transaction(function () use ($patient, $id, $quantite) {
        $fiche = DB::table('medications')
            ->where('id', $id)
            ->where('patient_id', $patient->id)
            ->where('status', 'active');

        $maintenant = now();

        $lignes = (clone $fiche)
            ->whereRaw('current_stock + CAST(? AS DECIMAL(8,2)) <= 999999.99', [$quantite])
            ->increment('current_stock', $quantite, ['updated_at' => $maintenant]);

        if ($lignes === 0) {
            abort_unless($fiche->exists(), 404);
            abort(409, 'Cette quantité porterait le stock au-delà de sa limite.');
        }

        DB::table('stock_movements')->insert([
            'medication_id' => $id,
            'type' => 'refill',
            'quantity_change' => $quantite,
            'moved_at' => $maintenant,
            'created_by' => $patient->id,
            'created_at' => $maintenant,
            'updated_at' => $maintenant,
        ]);

        $medicament = $fiche->first(['id', 'current_stock', 'minimum_threshold']);
        $medicament->stock_low = (float) $medicament->current_stock
            <= (float) $medicament->minimum_threshold;
        $this->ajouterAutonomie(collect([$medicament]));
        return $medicament;
    }, 3);

    return response()->json(['data' => $stock]);
    }
    public function movements(Request $request, int $id): JsonResponse
    {
        $medicament = DB::table('medications')
            ->where('id', $id)
            ->where('patient_id', $request->user()->id)
            ->first(['id', 'name', 'dosage', 'stock_unit', 'current_stock', 'minimum_threshold']);

        abort_if($medicament === null, 404);
        $this->ajouterAutonomie(collect([$medicament]));

        $mouvements = DB::table('stock_movements')
            ->where('medication_id', $medicament->id)
            ->orderByDesc('moved_at')
            ->orderByDesc('id')
            ->paginate(10, ['id', 'type', 'quantity_change', 'moved_at']);

        return response()->json([
            'medication' => $medicament,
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
