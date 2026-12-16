<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DoseController extends Controller
{
    public function history(Request $request): JsonResponse
{
    $historique = DB::table('dose_records')
        ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
        ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
        ->where('medications.patient_id', $request->user()->id)
        ->whereIn('dose_records.status', ['taken', 'missed', 'skipped'])
        ->orderByDesc('dose_records.scheduled_at')
        ->orderByDesc('dose_records.id')
        ->paginate(10, [
            'dose_records.id',
            'medications.name as medication_name',
            'medications.dosage',
            'dose_records.scheduled_at',
            'dose_records.confirmed_at',
            'dose_records.status',
        ]);

    return response()->json($historique);
}
public function adherence(Request $request): JsonResponse
{
    $aujourdhui = today();
    $debut = $aujourdhui->copy()->subDays(6);
    $demain = $aujourdhui->copy()->addDay();

    $groupes = DB::table('dose_records')
        ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
        ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
        ->where('medications.patient_id', $request->user()->id)
        ->where('dose_records.scheduled_at', '>=', $debut)
        ->where('dose_records.scheduled_at', '<', $demain)
        ->whereIn('dose_records.status', ['taken', 'missed', 'skipped'])
        ->select('dose_records.status')
        ->selectRaw("DATE_FORMAT(dose_records.scheduled_at, '%H:%i') as intake_time")
        ->selectRaw('COUNT(*) as nombre')
        ->selectRaw('COUNT(DISTINCT DATE(dose_records.scheduled_at)) as nombre_jours')
        ->groupBy('dose_records.status', 'intake_time')
        ->orderBy('intake_time')
        ->get();

    $confirmees = (int) $groupes->where('status', 'taken')->sum('nombre');
    $total = (int) $groupes->sum('nombre');

    $oublisRepetes = $groupes
        ->where('status', 'missed')
        ->where('nombre_jours', '>=', 2)
        ->map(function ($groupe) {
            return [
                'intake_time' => $groupe->intake_time,
                'missed_days' => (int) $groupe->nombre_jours,
            ];
        })
        ->values();

    return response()->json([
        'data' => [
            'start_date' => $debut->toDateString(),
            'end_date' => $aujourdhui->toDateString(),
            'confirmed' => $confirmees,
            'total' => $total,
            'rate' => $total > 0 ? round($confirmees * 100 / $total, 1) : null,
            'repeated_misses' => $oublisRepetes,
        ],
    ]);
}
    public function store(Request $request): JsonResponse
{
    $patient = $request->user();
    $role = strtolower((string) $patient->getRawOriginal('role'));
    abort_unless($role === 'patient', 403, 'Cette action est réservée aux patients.');

    $donnees = $request->validate([
        'dose_record_id' => ['required', 'integer'],
        'status' => ['required', 'in:taken,missed'],
    ]);

    $statut = $donnees['status'];

    $id = DB::transaction(function () use ($patient, $donnees, $statut) {
        $prise = DB::table('dose_records')
            ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
            ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
            ->where('dose_records.id', $donnees['dose_record_id'])
            ->where('medications.patient_id', $patient->id)
            ->lockForUpdate()
            ->first([
                'dose_records.id',
                'dose_records.status',
                'dose_records.scheduled_at',
                'dose_records.planned_quantity',
                'medications.id as medication_id',
            ]);

        abort_if($prise === null, 404);

        if ($prise->status === $statut) {
            return $prise->id;
        }

        abort_unless($prise->status === 'pending', 409, 'Cette prise est déjà enregistrée.');

        $maintenant = now();

        if ($statut === 'missed') {
            abort_if(
                $prise->scheduled_at > $maintenant->toDateTimeString(),
                409,
                'Tu peux signaler un oubli à partir de l’heure prévue.'
            );

            DB::table('dose_records')->where('id', $prise->id)->update([
                'status' => 'missed',
                'updated_at' => $maintenant,
            ]);

            return $prise->id;
        }

        $quantite = (string) $prise->planned_quantity;
        abort_if((float) $quantite <= 0, 409, 'Quantité prévue invalide.');

        $lignes = DB::table('medications')
            ->where('id', $prise->medication_id)
            ->where('patient_id', $patient->id)
            ->where('current_stock', '>=', $quantite)
            ->decrement('current_stock', $quantite, ['updated_at' => $maintenant]);

        abort_if($lignes === 0, 409, 'Stock enregistré insuffisant pour cette prise.');

        DB::table('dose_records')->where('id', $prise->id)->update([
            'status' => 'taken',
            'confirmed_at' => $maintenant,
            'confirmed_by' => $patient->id,
            'updated_at' => $maintenant,
        ]);

        DB::table('stock_movements')->insert([
            'medication_id' => $prise->medication_id,
            'dose_record_id' => $prise->id,
            'type' => 'intake',
            'quantity_change' => '-' . $quantite,
            'moved_at' => $maintenant,
            'created_by' => $patient->id,
            'created_at' => $maintenant,
            'updated_at' => $maintenant,
        ]);

        return $prise->id;
    }, 3);

    return response()->json(['id' => $id, 'status' => $statut]);
}
}
