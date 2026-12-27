<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Carbon\Carbon;
use App\Models\TreatmentSchedule;
use App\Models\User;
use App\Notifications\PatientDataChangedNotification;
use App\Services\ActivityLogger;
use App\Services\SeuilAutomatique;
use App\Services\DoseGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class ScheduleController extends Controller
{
    public function store(Request $request): JsonResponse
{
    $acteur = $request->user(); // the patient, or a tutor with can_manage_treatments

    $donnees = $request->validate([
        'patient_id' => ['sometimes', 'integer'], // sent by the tutor screens; absent = myself
        'medication_id' => ['required', 'integer'],
        'start_date' => ['required', 'date_format:Y-m-d'],
        'end_date' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:start_date'],
        ...$this->reglesPrises(),
    ]);

    $patient = $this->patientCible($request);

    [$id, $sujet] = DB::transaction(function () use ($donnees, $patient, $acteur) {
        $medicament = DB::table('medications')
            ->where('id', $donnees['medication_id'])
            ->where('patient_id', $patient->id)
            ->where('status', 'active')
            ->lockForUpdate()
            ->first();

        abort_if($medicament === null, 404, 'Médicament introuvable dans ta liste active.');

        $maintenant = now();
        $fin = $donnees['end_date'] ?? null;
        $statut = $fin !== null && $fin < $maintenant->toDateString()
            ? 'ended'
            : 'active';

        $traitementId = DB::table('treatment_schedules')->insertGetId([
            'medication_id' => $medicament->id,
            'created_by' => $acteur->id,
            'start_date' => $donnees['start_date'],
            'end_date' => $fin,
            'interval_days' => $donnees['interval_days'],
            'quantity_per_dose' => $donnees['quantity_per_dose'],
            'instructions' => $donnees['instructions'] ?? null,
            'status' => $statut,
            'created_at' => $maintenant,
            'updated_at' => $maintenant,
        ]);

        $this->enregistrerHoraires($traitementId, $donnees['intake_times']);

        ActivityLogger::log(
            $acteur,
            $patient->id,
            'treatment.created',
            TreatmentSchedule::find($traitementId),
            'Traitement planifié : ' . $medicament->name,
            [
                'start_date' => $donnees['start_date'],
                'end_date' => $fin,
                'quantity_per_dose' => $donnees['quantity_per_dose'],
                'interval_days' => $donnees['interval_days'],
                'intake_times' => $donnees['intake_times'],
            ]
        );

        return [$traitementId, $medicament->name . ' ' . ($medicament->dosage ?? '')];
    });

    PatientDataChangedNotification::sendIfByOther($acteur, $patient->id, 'treatment.created', $sujet);

    // Automatic low-stock threshold of this medication follows its treatments
    app(SeuilAutomatique::class)->recalculerParId($donnees['medication_id']);

    return response()->json(['id' => $id], 201);
}
    public function generateToday(Request $request, DoseGenerator $generator): JsonResponse
    {
        $patient = $request->user();
        $role = strtolower((string) $patient->getRawOriginal('role'));
        abort_unless($role === 'patient', 403, 'Cette action est réservée aux patients.');

        // Same code as the reminder engine (App\Services\DoseGenerator)
        $generator->generateForDate(now(), $patient->id);

        return $this->today($request, now()->toDateString());
    }

    public function today(Request $request, ?string $date = null): JsonResponse
    {
        $patient = $request->user();

        $role = strtolower((string) $patient->getRawOriginal('role'));

        abort_unless(
            $role === 'patient',
            403,
            'Cette action est réservée aux patients.'
        );
        $date ??= today()->toDateString();
        $prises = DB::table('dose_records')
            ->join('treatment_schedules', 'treatment_schedules.id', '=', 'dose_records.treatment_schedule_id')
            ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
            ->where('medications.patient_id', $patient->id)
            ->whereDate('dose_records.scheduled_at', $date)
            ->orderBy('dose_records.scheduled_at')
            ->get([
                'dose_records.id',
                'medications.name as medication_name',
                'medications.dosage',
                'medications.form as medication_form', // the form's picture helps those who read with difficulty
                'dose_records.scheduled_at',
                'dose_records.status',
            ]);
        $heureActuelle = now()->toDateTimeString();

        foreach ($prises as $prise) {
            $prise->can_mark_missed = $prise->status === 'pending'
                && $prise->scheduled_at <= $heureActuelle;
        }

        return response()->json(['data' => $prises]);
    }


public function week(Request $request): JsonResponse
{
    $patient = $request->user();

    $role = strtolower((string) $patient->getRawOriginal('role'));

    abort_unless(
        $role === 'patient',
        403,
        'Cette action est réservée aux patients.'
    );

    $donnees = $request->validate([
        'start_date' => ['nullable', 'date_format:Y-m-d'],
    ]);

    // Use the requested date, or today, then find that week's Monday.
    $debut = isset($donnees['start_date'])
        ? Carbon::createFromFormat('Y-m-d', $donnees['start_date'])->startOfWeek(Carbon::MONDAY)
        : today()->startOfWeek(Carbon::MONDAY);

    $fin = $debut->copy()->endOfWeek(Carbon::SUNDAY);

    // Find treatments that overlap this week.
    $traitements = DB::table('treatment_schedules')
        ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
        ->where('medications.patient_id', $patient->id)
        ->whereDate('treatment_schedules.start_date', '<=', $fin->toDateString())
        ->where(function ($query) use ($debut) {
            $query->whereNull('treatment_schedules.end_date')
                ->orWhereDate('treatment_schedules.end_date', '>=', $debut->toDateString());
        })
        ->orderBy('medications.name')
        ->get([
            'treatment_schedules.id',
            'treatment_schedules.start_date',
            'treatment_schedules.end_date',
            'treatment_schedules.interval_days',
            'treatment_schedules.quantity_per_dose',
            'medications.name as medication_name',
            'medications.dosage',
            'medications.stock_unit',
        ]);

    $identifiants = $traitements->pluck('id');

    // Retrieve the intake times for these treatments.
    $horaires = DB::table('schedule_times')
        ->whereIn('treatment_schedule_id', $identifiants)
        ->orderBy('intake_time')
        ->get(['treatment_schedule_id', 'intake_time'])
        ->groupBy('treatment_schedule_id');

    // Retrieve existing dose records only. Do not create new ones.
    $prisesExistantes = DB::table('dose_records')
        ->whereIn('treatment_schedule_id', $identifiants)
        ->whereBetween('scheduled_at', [
            $debut->toDateString() . ' 00:00:00',
            $fin->toDateString() . ' 23:59:59',
        ])
        ->get([
            'id',
            'treatment_schedule_id',
            'scheduled_at',
            'status',
            'confirmed_at',
        ]);

    $prisesParCle = [];

    foreach ($prisesExistantes as $prise) {
        $cle = $prise->treatment_schedule_id . '|' . $prise->scheduled_at;
        $prisesParCle[$cle] = $prise;
    }

    $jours = [];
    $maintenant = now();

    // Build the seven days, Monday through Sunday.
    for ($date = $debut->copy(); $date->lte($fin); $date->addDay()) {
        $dateTexte = $date->toDateString();
        $prisesDuJour = [];

        foreach ($traitements as $traitement) {
            $debutTraitement = Carbon::parse($traitement->start_date);

            if ($date->lt($debutTraitement)) {
                continue;
            }

            if (
                $traitement->end_date !== null &&
                $date->gt(Carbon::parse($traitement->end_date))
            ) {
                continue;
            }

            // Respect the recurrence interval.
            $joursEcoules = $debutTraitement->diffInDays($date);

            if ($joursEcoules % $traitement->interval_days !== 0) {
                continue;
            }

            $horairesTraitement = $horaires->get($traitement->id, collect());

            foreach ($horairesTraitement as $horaire) {
                $heure = substr($horaire->intake_time, 0, 8);
                $scheduledAt = $dateTexte . ' ' . $heure;

                $cle = $traitement->id . '|' . $scheduledAt;
                $priseExistante = $prisesParCle[$cle] ?? null;

                $statut = $priseExistante
                    ? $priseExistante->status
                    : 'scheduled';

                $prisesDuJour[] = [
                    'dose_record_id' => $priseExistante?->id,
                    'treatment_schedule_id' => $traitement->id,
                    'medication_name' => $traitement->medication_name,
                    'dosage' => $traitement->dosage,
                    'stock_unit' => $traitement->stock_unit,
                    'planned_quantity' => $traitement->quantity_per_dose,
                    'scheduled_at' => $scheduledAt,
                    'status' => $statut,
                    'confirmed_at' => $priseExistante?->confirmed_at,
                    'can_mark_missed' => $statut === 'pending'
                        && $scheduledAt <= $maintenant->toDateTimeString(),
                ];
            }
        }

        $jours[] = [
            'date' => $dateTexte,
            'doses' => $prisesDuJour,
        ];
    }

    return response()->json([
        'data' => [
            'week_start' => $debut->toDateString(),
            'week_end' => $fin->toDateString(),
            'days' => $jours,
        ],
    ]);
}


    public function index(Request $request): JsonResponse
{
    // ?patient_id= sent by the tutor screens; absent = myself
    $patient = $this->patientCible($request);

    $traitements = DB::table('treatment_schedules')
        ->join('medications', 'medications.id', '=', 'treatment_schedules.medication_id')
        ->where('medications.patient_id', $patient->id)
        ->orderBy('medications.name')
        ->orderByDesc('treatment_schedules.start_date')
        ->get([
            'treatment_schedules.id',
            'medications.name as medication_name',
            'medications.dosage',
            'medications.stock_unit',
            'treatment_schedules.start_date',
            'treatment_schedules.end_date',
            'treatment_schedules.interval_days',
            'treatment_schedules.quantity_per_dose',
            'treatment_schedules.instructions',
            'treatment_schedules.status',
        ]);

    $horairesParTraitement = DB::table('schedule_times')
        ->whereIn('treatment_schedule_id', $traitements->pluck('id'))
        ->orderBy('intake_time')
        ->get(['treatment_schedule_id', 'intake_time'])
        ->groupBy('treatment_schedule_id');

    // Doses already answered (taken or not taken): a treatment WITH answers is history and
    // cannot be deleted, only stopped. Without answers it can be deleted (wrong entry).
    $reponsesParTraitement = DB::table('dose_records')
        ->whereIn('treatment_schedule_id', $traitements->pluck('id'))
        ->whereIn('status', ['taken', 'skipped'])
        ->groupBy('treatment_schedule_id')
        ->selectRaw('treatment_schedule_id, COUNT(*) as total')
        ->pluck('total', 'treatment_schedule_id');

    foreach ($traitements as $traitement) {
        $traitement->intake_times = $horairesParTraitement
            ->get($traitement->id, collect())
            ->pluck('intake_time');
        $traitement->answered_doses = (int) ($reponsesParTraitement[$traitement->id] ?? 0);
    }

    return response()->json(['data' => $traitements]);
}
    public function updateEndDate(Request $request, int $id)
{
    $utilisateur = $request->user(); // the patient, or a tutor with can_manage_treatments
    $patient = $this->patientDuTraitement($id);
    $medicamentId = DB::table('treatment_schedules')->where('id', $id)->value('medication_id');

    $donnees = $request->validate([
        'end_date' => ['present', 'nullable', 'date_format:Y-m-d'],
    ]);

    $sujet = null;

    $reponse = DB::transaction(function () use ($utilisateur, $patient, $id, $donnees, &$sujet) {
        $traitement = DB::table('treatment_schedules as s')
            ->join('medications as m', 'm.id', '=', 's.medication_id')
            ->where('s.id', $id)
            ->where('m.patient_id', $patient->id)
            ->where('s.status', 'active')
            ->where('m.status', 'active')
            ->select('s.id', 's.start_date', 'm.name', 'm.dosage')
            ->lockForUpdate()
            ->first();

        if (!$traitement) {
            return response()->json(['message' => 'Traitement actif introuvable.'], 404);
        }

        $dateFin = $donnees['end_date'];
        $dateMinimale = max($traitement->start_date, today()->toDateString());

        if ($dateFin !== null && $dateFin < $dateMinimale) {
            return response()->json([
                'message' => 'Choisis une date de fin à partir du ' . $dateMinimale . '.',
            ], 422);
        }

        DB::table('treatment_schedules')
            ->where('id', $traitement->id)
            ->update([
                'end_date' => $dateFin,
                'updated_at' => now(),
            ]);

        $sujet = $traitement->name . ' ' . ($traitement->dosage ?? '');

        ActivityLogger::log(
            $utilisateur,
            $patient->id,
            'treatment.end_date_changed',
            TreatmentSchedule::find($traitement->id),
            'Date de fin du traitement : ' . ($dateFin ?? 'aucune (traitement en cours)'),
            ['end_date' => $dateFin]
        );

        return response()->json([
            'data' => [
                'id' => $traitement->id,
                'end_date' => $dateFin,
            ],
        ]);
    }, 3);

    if ($sujet !== null) {
        PatientDataChangedNotification::sendIfByOther($utilisateur, $patient->id, 'treatment.end_date_changed', $sujet);
    }

    // Automatic low-stock threshold follows the treatment change
    app(SeuilAutomatique::class)->recalculerParId($medicamentId);

    return $reponse;
}
    public function update(Request $request, int $id): JsonResponse
    {
        $utilisateur = $request->user(); // the patient, or a tutor with can_manage_treatments
        $patient = $this->patientDuTraitement($id);
        $medicamentId = DB::table('treatment_schedules')->where('id', $id)->value('medication_id');

        $donnees = $request->validate($this->reglesPrises());

        $sujet = null;

        $reponse = DB::transaction(function () use ($utilisateur, $patient, $id, $donnees, &$sujet) {
            $planification = DB::table('treatment_schedules as s')
                ->join('medications as m', 'm.id', '=', 's.medication_id')
                ->where('s.id', $id)
                ->where('m.patient_id', $patient->id)
                ->where('m.status', 'active')
                ->select('s.id', 's.start_date', 's.status', 'm.name', 'm.dosage')
                ->lockForUpdate()
                ->first();

            if ($planification === null) {
                return response()->json(['message' => 'Planification introuvable.'], 404);
            }

            if (
                $planification->status !== 'active' ||
                $planification->start_date <= today()->toDateString()
            ) {
                return response()->json([
                    'message' => 'Seule une planification qui débute après aujourd’hui peut être modifiée.',
                ], 409);
            }

            $priseExistante = DB::table('dose_records')
                ->where('treatment_schedule_id', $planification->id)
                ->lockForUpdate()
                ->first(['id']);

            if ($priseExistante !== null) {
                return response()->json([
                    'message' => 'Des prises sont déjà associées à cette planification.',
                ], 409);
            }

            $frequence = (int) $donnees['interval_days'];
            $quantite = $donnees['quantity_per_dose'];
            $horaires = array_values($donnees['intake_times']);
            sort($horaires, SORT_STRING);

            DB::table('treatment_schedules')
                ->where('id', $planification->id)
                ->update([
                    'interval_days' => $frequence,
                    'quantity_per_dose' => $quantite,
                    'instructions' => array_key_exists('instructions', $donnees)
                        ? $donnees['instructions']
                        : DB::raw('instructions'), // not sent = unchanged
                    'updated_at' => now(),
                ]);

            DB::table('schedule_times')
                ->where('treatment_schedule_id', $planification->id)
                ->delete();
            $this->enregistrerHoraires($planification->id, $horaires);

            $sujet = $planification->name . ' ' . ($planification->dosage ?? '');

            ActivityLogger::log(
                $utilisateur,
                $patient->id,
                'treatment.updated',
                TreatmentSchedule::find($planification->id),
                'Planification modifiée',
                ['interval_days' => $frequence, 'quantity_per_dose' => $quantite, 'intake_times' => $horaires]
            );

            return response()->json([
                'data' => [
                    'id' => $planification->id,
                    'interval_days' => $frequence,
                    'quantity_per_dose' => $quantite,
                    'intake_times' => $horaires,
                ],
            ]);
        }, 3);

        if ($sujet !== null) {
            PatientDataChangedNotification::sendIfByOther($utilisateur, $patient->id, 'treatment.updated', $sujet);
        }

        // Automatic low-stock threshold follows the treatment change
        app(SeuilAutomatique::class)->recalculerParId($medicamentId);

        return $reponse;
    }

    public function cancelUpcoming(Request $request, int $id)
{
    $utilisateur = $request->user(); // the patient, or a tutor with can_manage_treatments
    $patient = $this->patientDuTraitement($id);
    $medicamentId = DB::table('treatment_schedules')->where('id', $id)->value('medication_id');

    $sujet = null;

    $reponse = DB::transaction(function () use ($utilisateur, $patient, $id, &$sujet) {
        $planification = DB::table('treatment_schedules as s')
            ->join('medications as m', 'm.id', '=', 's.medication_id')
            ->where('s.id', $id)
            ->where('m.patient_id', $patient->id)
            ->select('s.id', 's.start_date', 's.status', 'm.name', 'm.dosage')
            ->lockForUpdate()
            ->first();

        if (!$planification) {
            return response()->json(['message' => 'Planification introuvable.'], 404);
        }

        // A treatment can be deleted (wrong entry) as long as NOBODY answered one of its doses.
        // Answered doses are the patient's history (and may have moved the stock): then the
        // treatment can only be stopped (end date), never erased.
        $prisesRepondues = DB::table('dose_records')
            ->where('treatment_schedule_id', $planification->id)
            ->whereIn('status', ['taken', 'skipped'])
            ->lockForUpdate()
            ->count();

        if ($prisesRepondues > 0) {
            return response()->json([
                'message' => 'Des prises de ce traitement ont déjà reçu une réponse : il ne peut plus être supprimé. Vous pouvez l’arrêter en indiquant une date de fin.',
            ], 409);
        }

        // Unanswered doses (pending / missed) go with the treatment (cascade in the database);
        // their "missed dose" alerts would otherwise point to doses that no longer exist.
        $idsPrises = DB::table('dose_records')
            ->where('treatment_schedule_id', $planification->id)
            ->pluck('id');

        DB::table('alerts')->whereIn('dose_record_id', $idsPrises)->delete();

        $sujet = $planification->name . ' ' . ($planification->dosage ?? '');

        ActivityLogger::log(
            $utilisateur,
            $patient->id,
            'treatment.cancelled',
            null,
            'Traitement supprimé (aucune prise répondue)',
            [
                'treatment_schedule_id' => $planification->id,
                'start_date' => $planification->start_date,
                'unanswered_doses_removed' => $idsPrises->count(),
            ]
        );

        DB::table('treatment_schedules')
            ->where('id', $planification->id)
            ->delete();

        return response()->noContent();
    }, 3);

    if ($sujet !== null) {
        PatientDataChangedNotification::sendIfByOther($utilisateur, $patient->id, 'treatment.cancelled', $sujet);
    }

    // Automatic low-stock threshold follows the treatment change
    app(SeuilAutomatique::class)->recalculerParId($medicamentId);

    return $reponse;
}

    /**
     * The patient whose treatments are listed or created (feature B, B7).
     * No patient_id = the logged-in user. Rules: TreatmentSchedulePolicy (404 / 403).
     */
    private function patientCible(Request $request): User
    {
        $acteur = $request->user();
        $patientId = $request->input('patient_id');

        if ($patientId === null) {
            $patient = $acteur;
        } else {
            abort_unless(filter_var($patientId, FILTER_VALIDATE_INT) !== false, 422, 'Patient invalide.');
            $patient = User::find((int) $patientId);
            abort_if($patient === null, 404, 'Patient introuvable.');
        }

        Gate::forUser($acteur)->authorize('manage', [TreatmentSchedule::class, $patient]);

        return $patient;
    }

    /**
     * The patient who owns an existing treatment, after the same permission check.
     */
    private function patientDuTraitement(int $id): User
    {
        $patientId = DB::table('treatment_schedules as s')
            ->join('medications as m', 'm.id', '=', 's.medication_id')
            ->where('s.id', $id)
            ->value('m.patient_id');

        abort_if($patientId === null, 404, 'Planification introuvable.');

        $patient = User::findOrFail($patientId);
        Gate::authorize('manage', [TreatmentSchedule::class, $patient]);

        return $patient;
    }

    private function reglesPrises(): array
    {
        return [
            'interval_days' => ['required', 'integer', 'between:1,255'],
            'quantity_per_dose' => ['required', 'numeric', 'decimal:0,2', 'between:0.01,999999.99'],
            'intake_times' => ['required', 'array', 'min:1'],
            'intake_times.*' => ['required', 'date_format:H:i', 'distinct'],
            'instructions' => ['nullable', 'string', 'max:255'], // e.g. "après le repas"
        ];
    }

    private function enregistrerHoraires(int $traitementId, array $heures): void
    {
        $horaires = [];

        foreach ($heures as $heure) {
            $horaires[] = [
                'treatment_schedule_id' => $traitementId,
                'intake_time' => $heure . ':00',
            ];
        }

        DB::table('schedule_times')->insert($horaires);
    }
}
