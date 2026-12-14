<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\DoseRecord;
use App\Models\Medication;
use App\Models\TreatmentSchedule;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class AccompagnementController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $utilisateur = $this->accompagnant($request);
        $patients = $this->patientsAutorises($utilisateur)
            ->orderBy('users.name')
            ->orderBy('users.id')
            ->get(['users.id', 'users.name'])
            ->map(fn (User $patient) => ['id' => $patient->id, 'name' => $patient->name]);

        return response()->json(['data' => $patients]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $utilisateur = $this->accompagnant($request);

        return DB::transaction(function () use ($id, $utilisateur) {
            $patients = $this->patientsAutorises($utilisateur);
            if ($utilisateur->isTutor()) {
                $patients->withPivot(['can_confirm_doses', 'can_manage_treatments', 'can_manage_stock']);
            }

            $patient = $patients->where('users.id', $id)
                ->sharedLock()
                ->first(['users.id', 'users.name']);

            abort_if($patient === null, 404, 'Patient introuvable.');

            $supervision = $utilisateur->isSupervisor();
            $suiviPrises = $supervision || (bool) ($patient->pivot->can_confirm_doses ?? false);
            $suiviPlanning = $suiviPrises || (bool) ($patient->pivot->can_manage_treatments ?? false);
            $suiviStock = $supervision || (bool) ($patient->pivot->can_manage_stock ?? false);

            $typesAlertes = [];
            if ($suiviPrises) {
                $typesAlertes = [Alert::TYPE_MISSED_DOSE, Alert::TYPE_REPEATED_MISSED_DOSES];
            }
            if ($suiviStock) {
                $typesAlertes[] = Alert::TYPE_LOW_STOCK;
            }

            return response()->json([
                'data' => [
                    'patient' => ['id' => $patient->id, 'name' => $patient->name],
                    'planning' => $suiviPlanning ? $this->planningDuJour($patient->id) : null,
                    'historique' => $suiviPrises ? $this->historiqueRecent($patient->id) : null,
                    'alertes' => $typesAlertes === [] ? null : $this->alertesRecentes($patient->id, $typesAlertes),
                ],
            ]);
        }, 3);
    }

    private function accompagnant(Request $request): User
    {
        $utilisateur = $request->user();

        abort_unless(
            $utilisateur instanceof User
                && $utilisateur->isActive()
                && ($utilisateur->isTutor() || $utilisateur->isSupervisor()),
            403,
            'Cet espace est réservé aux tuteurs et superviseurs autorisés.'
        );

        return $utilisateur;
    }

    private function patientsAutorises(User $utilisateur): BelongsToMany
    {
        if ($utilisateur->isTutor()) {
            $patients = $utilisateur->accompaniedPatients()
                ->wherePivotNull('revoked_at')
                ->where(function ($requete) {
                    $requete->whereNull('care_relationships.authorized_at')
                        ->orWhere('care_relationships.authorized_at', '<=', now());
                });
        } else {
            $patients = $utilisateur->supervisedPatients()
                ->wherePivot('assigned_at', '<=', now())
                ->wherePivotNull('ended_at');
        }

        return $patients
            ->where('users.role', User::ROLE_PATIENT)
            ->where('users.account_status', User::STATUS_ACTIVE);
    }

    private function planningDuJour(int $patientId): Collection
    {
        $date = today()->toDateString();

        return DB::table('treatment_schedules as traitements')
            ->join('medications as medicaments', 'medicaments.id', '=', 'traitements.medication_id')
            ->join('schedule_times as horaires', 'horaires.treatment_schedule_id', '=', 'traitements.id')
            ->leftJoin('dose_records as prises', function ($jointure) use ($date) {
                $jointure->on('prises.treatment_schedule_id', '=', 'traitements.id')
                    ->whereRaw('prises.scheduled_at = TIMESTAMP(?, horaires.intake_time)', [$date]);
            })
            ->where('medicaments.patient_id', $patientId)
            ->where('medicaments.status', Medication::STATUS_ACTIVE)
            ->where('traitements.status', TreatmentSchedule::STATUS_ACTIVE)
            ->where('traitements.start_date', '<=', $date)
            ->where(function (Builder $requete) use ($date) {
                $requete->whereNull('traitements.end_date')
                    ->orWhere('traitements.end_date', '>=', $date);
            })
            ->whereRaw('MOD(DATEDIFF(?, traitements.start_date), traitements.interval_days) = 0', [$date])
            ->orderBy('horaires.intake_time')
            ->orderBy('horaires.id')
            ->select([
                'horaires.id',
                'horaires.intake_time',
                'medicaments.name as medication_name',
                'medicaments.dosage',
                'prises.status',
                'prises.scheduled_at',
            ])
            ->selectRaw('COALESCE(prises.confirmed_at, prises.taken_at) as confirmed_at')
            ->get();
    }

    private function historiqueRecent(int $patientId): Collection
    {
        return DB::table('dose_records as prises')
            ->join('treatment_schedules as traitements', 'traitements.id', '=', 'prises.treatment_schedule_id')
            ->join('medications as medicaments', 'medicaments.id', '=', 'traitements.medication_id')
            ->where('medicaments.patient_id', $patientId)
            ->whereIn('prises.status', [DoseRecord::STATUS_TAKEN, DoseRecord::STATUS_MISSED, DoseRecord::STATUS_SKIPPED])
            ->orderByDesc('prises.scheduled_at')
            ->orderByDesc('prises.id')
            ->limit(10)
            ->select([
                'prises.id',
                'prises.scheduled_at',
                'prises.status',
                'medicaments.name as medication_name',
                'medicaments.dosage',
            ])
            ->selectRaw('COALESCE(prises.confirmed_at, prises.taken_at) as confirmed_at')
            ->get();
    }

    private function alertesRecentes(int $patientId, array $typesAlertes): Collection
    {
        return DB::table('alerts as alertes')
            ->leftJoin('medications as medicaments', function ($jointure) {
                $jointure->on('medicaments.id', '=', 'alertes.medication_id')
                    ->on('medicaments.patient_id', '=', 'alertes.patient_id');
            })
            ->where('alertes.patient_id', $patientId)
            ->whereIn('alertes.type', $typesAlertes)
            ->orderByDesc('alertes.created_at')
            ->orderByDesc('alertes.id')
            ->limit(20)
            ->get([
                'alertes.id',
                'alertes.type',
                'alertes.severity',
                'alertes.status',
                'alertes.created_at',
                'medicaments.name as medication_name',
            ]);
    }
}
