<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AccompagnementController extends Controller
{
    /**
     * List only the patients assigned to the authenticated tutor or supervisor.
     */
    public function index(Request $request): JsonResponse
    {
        $utilisateur = $request->user();
        $role = strtolower((string) $utilisateur->getRawOriginal('role'));

        if ($role === 'tutor') {
            $patients = DB::table('care_relationships')
                ->join('users', 'users.id', '=', 'care_relationships.patient_id')
                ->where('care_relationships.tutor_id', $utilisateur->id)
                ->where('care_relationships.status', 'active')
                ->orderBy('users.name')
                ->get(['users.id', 'users.name']);
        } elseif ($role === 'supervisor') {
            $patients = DB::table('supervisor_assignments')
                ->join('users', 'users.id', '=', 'supervisor_assignments.patient_id')
                ->where('supervisor_assignments.supervisor_id', $utilisateur->id)
                ->where('supervisor_assignments.status', 'active')
                ->orderBy('users.name')
                ->get(['users.id', 'users.name']);
        } else {
            abort(403, 'Accès réservé aux tuteurs et superviseurs.');
        }

        // Small read-only counters for the patient list (2 grouped queries, not one per patient)
        $ids = $patients->pluck('id');

        $alertesNouvelles = DB::table('alerts')
            ->whereIn('patient_id', $ids)
            ->where('status', 'new')
            ->groupBy('patient_id')
            ->selectRaw('patient_id, COUNT(*) as total')
            ->pluck('total', 'patient_id');

        $prisesDuJour = DB::table('dose_records')
            ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
            ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
            ->whereIn('medications.patient_id', $ids)
            ->whereDate('dose_records.scheduled_at', today()->toDateString())
            ->groupBy('medications.patient_id')
            ->selectRaw('medications.patient_id')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(dose_records.status = 'taken') as taken")
            ->get()
            ->keyBy('patient_id');

        $patients = $patients->map(fn ($patient) => [
            'id' => $patient->id,
            'name' => $patient->name,
            'new_alerts' => (int) ($alertesNouvelles[$patient->id] ?? 0),
            'today' => [
                'taken' => (int) ($prisesDuJour[$patient->id]->taken ?? 0),
                'total' => (int) ($prisesDuJour[$patient->id]->total ?? 0),
            ],
        ])->values();

        return response()->json(['data' => $patients]);
    }


    /**
     * Return dashboard statistics for the authenticated tutor or supervisor.
     */
    public function dashboard(Request $request): JsonResponse
    {
        $utilisateur = $request->user();
        $role = strtolower((string) $utilisateur->getRawOriginal('role'));

        // Get only patients actively assigned to this user.
        if ($role === 'tutor') {
            $patientIds = DB::table('care_relationships')
                ->where('tutor_id', $utilisateur->id)
                ->where('status', 'active')
                ->pluck('patient_id')
                ->unique()
                ->values();
        } elseif ($role === 'supervisor') {
            $patientIds = DB::table('supervisor_assignments')
                ->where('supervisor_id', $utilisateur->id)
                ->where('status', 'active')
                ->pluck('patient_id')
                ->unique()
                ->values();
        } else {
            abort(403, 'Accès réservé aux tuteurs et superviseurs.');
        }

        $date = today()->toDateString();

        // Today's existing doses for authorized patients.
        $prises = DB::table('dose_records')
            ->join(
                'treatment_schedules',
                'treatment_schedules.id',
                '=',
                'dose_records.treatment_schedule_id'
            )
            ->join(
                'medications',
                'medications.id',
                '=',
                'treatment_schedules.medication_id'
            )
            ->whereIn('medications.patient_id', $patientIds)
            ->whereDate('dose_records.scheduled_at', $date);

        $statistiquesPrises = [
            'total' => (clone $prises)->count('dose_records.id'),
            'taken' => (clone $prises)->where('dose_records.status', 'taken')->count('dose_records.id'),
            'pending' => (clone $prises)->where('dose_records.status', 'pending')->count('dose_records.id'),
            'missed' => (clone $prises)->where('dose_records.status', 'missed')->count('dose_records.id'),
            'skipped' => (clone $prises)->where('dose_records.status', 'skipped')->count('dose_records.id'),
        ];

        // Alerts that have not yet been resolved.
        $alertesActives = DB::table('alerts')
            ->whereIn('patient_id', $patientIds)
            ->whereIn('status', ['new', 'reviewed']);

        $nombreAlertesActives = (clone $alertesActives)->count();

        // Five most recent alerts, including the patient's name.
        $alertesRecentes = DB::table('alerts')
            ->join('users', 'users.id', '=', 'alerts.patient_id')
            ->leftJoin('medications', 'medications.id', '=', 'alerts.medication_id')
            ->whereIn('alerts.patient_id', $patientIds)
            ->orderByDesc('alerts.created_at')
            ->orderByDesc('alerts.id')
            ->limit(5)
            ->get([
                'alerts.id',
                'alerts.type',
                'alerts.severity',
                'alerts.status',
                'alerts.message',
                'alerts.created_at',
                'users.name as patient_name',
                'medications.name as medication_name',
            ]);

        return response()->json([
            'data' => [
                'patients_count' => $patientIds->count(),
                'doses' => $statistiquesPrises,
                'active_alerts_count' => $nombreAlertesActives,
                'recent_alerts' => $alertesRecentes,
            ],
        ]);
    }


    /**
     * Show the authorized patient's daily schedule, recent history and alerts.
     */
    public function show(Request $request, int $patientId): JsonResponse
    {
        $utilisateur = $request->user();
        $role = strtolower((string) $utilisateur->getRawOriginal('role'));

        // What this user may DO for the patient (React shows the buttons accordingly;
        // Laravel checks again on each action through the Policies)
        $permissions = [
            'can_confirm_doses' => false,
            'can_manage_medications' => false,
            'can_manage_treatments' => false,
            'can_manage_stock' => false, // add stock only (refill)
        ];

        if ($role === 'tutor') {
            $lien = DB::table('care_relationships')
                ->where('patient_id', $patientId)
                ->where('tutor_id', $utilisateur->id)
                ->where('status', 'active')
                ->first(['can_confirm_doses', 'can_manage_medications', 'can_manage_treatments', 'can_manage_stock']);

            $autorise = $lien !== null;

            // The 4 permissions offered in the app
            foreach (array_keys($permissions) as $permission) {
                $permissions[$permission] = (bool) ($lien->{$permission} ?? false);
            }
            // "Gérer les médicaments" includes adding stock
            $permissions['can_manage_stock'] = $permissions['can_manage_stock'] || $permissions['can_manage_medications'];
        } elseif ($role === 'supervisor') {
            $autorise = DB::table('supervisor_assignments')
                ->where('patient_id', $patientId)
                ->where('supervisor_id', $utilisateur->id)
                ->where('status', 'active')
                ->exists();
        } else {
            abort(403, 'Accès réservé aux tuteurs et superviseurs.');
        }

        // Return 404 for patients who are not assigned to this user.
        abort_unless($autorise, 404, 'Patient introuvable.');

        $date = today()->toDateString();

        // Today's doses: read existing records only. Never generate or modify doses here.
        $planning = DB::table('dose_records')
            ->join(
                'treatment_schedules',
                'treatment_schedules.id',
                '=',
                'dose_records.treatment_schedule_id'
            )
            ->join(
                'medications',
                'medications.id',
                '=',
                'treatment_schedules.medication_id'
            )
            ->where('medications.patient_id', $patientId)
            ->whereDate('dose_records.scheduled_at', $date)
            ->orderBy('dose_records.scheduled_at')
            ->get([
                'dose_records.id',
                'medications.name as medication_name',
                'medications.dosage',
                'medications.form as medication_form',
                'dose_records.scheduled_at',
                DB::raw("DATE_FORMAT(dose_records.scheduled_at, '%H:%i:%s') as intake_time"),
                'dose_records.status',
                'dose_records.confirmed_at',
            ]);

        // Most recent completed doses.
        $historique = DB::table('dose_records')
            ->join(
                'treatment_schedules',
                'treatment_schedules.id',
                '=',
                'dose_records.treatment_schedule_id'
            )
            ->join(
                'medications',
                'medications.id',
                '=',
                'treatment_schedules.medication_id'
            )
            ->where('medications.patient_id', $patientId)
            ->whereIn('dose_records.status', ['taken', 'missed', 'skipped'])
            ->orderByDesc('dose_records.scheduled_at')
            ->orderByDesc('dose_records.id')
            ->limit(10)
            ->get([
                'dose_records.id',
                'medications.name as medication_name',
                'medications.dosage',
                'dose_records.scheduled_at',
                'dose_records.confirmed_at',
                'dose_records.status',
            ]);

        // Latest alerts belonging to this patient.
        $alertes = DB::table('alerts')
            ->leftJoin('medications', 'medications.id', '=', 'alerts.medication_id')
            ->where('alerts.patient_id', $patientId)
            ->orderByDesc('alerts.created_at')
            ->orderByDesc('alerts.id')
            ->limit(10)
            ->get([
                'alerts.id',
                'alerts.type',
                'alerts.severity',
                'alerts.status',
                'alerts.message',
                'alerts.created_at',
                'alerts.resolved_at',
                'alerts.review_comment',
                'alerts.medication_id',
                'medications.name as medication_name',
            ]);

        // Summary for the file header (read-only, same 7-day rule as the patient's own adherence)
        $semaine = DB::table('dose_records')
            ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
            ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
            ->where('medications.patient_id', $patientId)
            ->where('dose_records.scheduled_at', '>=', today()->subDays(6))
            ->where('dose_records.scheduled_at', '<', today()->addDay())
            ->whereIn('dose_records.status', ['taken', 'missed', 'skipped'])
            ->groupBy('dose_records.status')
            ->selectRaw('dose_records.status, COUNT(*) as total')
            ->pluck('total', 'status');

        // Active medications at or under their low-stock threshold
        $stockFaible = DB::table('medications')
            ->where('patient_id', $patientId)
            ->where('status', 'active')
            ->whereColumn('current_stock', '<=', 'minimum_threshold')
            ->orderBy('name')
            ->get(['id', 'name', 'dosage', 'current_stock', 'minimum_threshold', 'stock_unit']);

        return response()->json([
            'data' => [
                'planning' => $planning,
                'historique' => $historique,
                'alertes' => $alertes,
                'permissions' => $permissions,
                'resume' => [
                    'semaine' => [
                        'taken' => (int) ($semaine['taken'] ?? 0),
                        'skipped' => (int) ($semaine['skipped'] ?? 0),
                        'missed' => (int) ($semaine['missed'] ?? 0),
                    ],
                    'stock_faible' => $stockFaible,
                ],
            ],
        ]);
    }
}
