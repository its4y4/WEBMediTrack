<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DoseRecord;
use App\Models\StockMovement;
use App\Services\ActivityLogger;
use App\Services\AlertService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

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

    // Repeated forgetting (US09): doses not taken, whether declared ("skipped")
    // or without answer ("missed"), on at least 2 different days at the same time
    $oublisRepetes = DB::table('dose_records')
        ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
        ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
        ->where('medications.patient_id', $request->user()->id)
        ->where('dose_records.scheduled_at', '>=', $debut)
        ->where('dose_records.scheduled_at', '<', $demain)
        ->whereIn('dose_records.status', ['missed', 'skipped'])
        ->selectRaw("DATE_FORMAT(dose_records.scheduled_at, '%H:%i') as intake_time")
        ->selectRaw('COUNT(DISTINCT DATE(dose_records.scheduled_at)) as missed_days')
        ->groupBy('intake_time')
        ->havingRaw('COUNT(DISTINCT DATE(dose_records.scheduled_at)) >= 2')
        ->orderBy('intake_time')
        ->get()
        ->map(fn ($groupe) => [
            'intake_time' => $groupe->intake_time,
            'missed_days' => (int) $groupe->missed_days,
        ])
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
    /**
     * POST /api/doses : answer a planned dose.
     *   status "taken"   = "Je l'ai prise"         -> the stock goes down
     *   status "skipped" = "Je ne l'ai pas prise"   -> no stock change
     * ("missed" = no answer at all: only the system sets it, never a button.)
     *
     * Who: the patient, or an active tutor with "can_confirm_doses" (DoseRecordPolicy).
     */
    public function store(Request $request, StockService $stock, AlertService $alerts): JsonResponse
    {
        $donnees = $request->validate([
            'dose_record_id' => ['required', 'integer'],
            'status' => ['required', 'in:taken,skipped'],
        ]);

        $dose = DoseRecord::with('treatmentSchedule.medication.patient')
            ->find($donnees['dose_record_id']);

        abort_if($dose === null, 404);

        Gate::authorize('answer', $dose); // 404 if not visible, 403 if no permission

        $utilisateur = $request->user();
        $statut = $donnees['status'];
        $medicament = $dose->treatmentSchedule->medication;

        $prise = DB::transaction(function () use ($dose, $statut, $utilisateur, $medicament, $stock, $alerts) {
            // Lock the dose: a double click (or patient + tutor at the same second) waits here
            $prise = DoseRecord::whereKey($dose->id)->lockForUpdate()->firstOrFail();

            // Same answer twice: nothing to do (and above all, no second stock deduction)
            if ($prise->status === $statut) {
                return $prise;
            }

            $maintenant = now();
            $ancienStatut = $prise->status;

            if ($ancienStatut === DoseRecord::STATUS_MISSED) {
                // A dose without answer can still be confirmed later the same day
                abort_unless(
                    $prise->scheduled_at->isSameDay($maintenant),
                    409,
                    'Cette prise date d’un jour précédent et ne peut plus être modifiée.'
                );
            } else {
                abort_unless($ancienStatut === DoseRecord::STATUS_PENDING, 409, 'Cette prise est déjà enregistrée.');
            }

            if ($statut === DoseRecord::STATUS_SKIPPED) {
                abort_if(
                    $prise->scheduled_at->greaterThan($maintenant),
                    409,
                    'Tu peux signaler une prise non effectuée à partir de l’heure prévue.'
                );
            }

            $prise->status = $statut;
            $prise->confirmed_at = $maintenant;
            $prise->confirmed_by = $utilisateur->id;
            $prise->save();

            if ($statut === DoseRecord::STATUS_TAKEN) {
                // The dose is ALWAYS recorded, even if the recorded stock is too low:
                // a correct history matters more than the stock number (it may become negative = "to correct").
                $stock->addMovement(
                    $medicament,
                    StockMovement::TYPE_INTAKE,
                    -1 * (float) $prise->planned_quantity,
                    $utilisateur,
                    $prise
                );
            }

            if ($ancienStatut === DoseRecord::STATUS_MISSED) {
                $alerts->resolveMissedDose($prise->id);
            }

            ActivityLogger::log(
                $utilisateur,
                $medicament->patient_id,
                $statut === DoseRecord::STATUS_TAKEN ? 'dose.taken' : 'dose.skipped',
                $prise,
                sprintf(
                    '%s %s — prise de %s %s',
                    $medicament->name,
                    $medicament->dosage ?? '',
                    $prise->scheduled_at->format('d/m H:i'),
                    $statut === DoseRecord::STATUS_TAKEN ? 'confirmée' : 'signalée comme non prise'
                ),
                ['previous_status' => $ancienStatut, 'status' => $statut]
            );

            return $prise;
        }, 3);

        $medicament->refresh();
        $stockActuel = (float) $medicament->current_stock;

        return response()->json([
            'id' => $prise->id,
            'status' => $prise->status,
            'confirmed_at' => $prise->confirmed_at?->toIso8601String(),
            'stock' => [
                'current_stock' => $stockActuel,
                'needs_correction' => $stockActuel < 0,
            ],
        ]);
    }
}