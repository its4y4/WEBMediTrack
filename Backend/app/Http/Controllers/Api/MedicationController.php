<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MedicationResource;
use App\Models\Medication;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\FormesMedicament;
use App\Notifications\PatientDataChangedNotification;
use App\Services\ActivityLogger;
use App\Services\AlertService;
use App\Services\SeuilAutomatique;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Medications of a patient.
 * WHO can do WHAT is decided by App\Policies\MedicationPolicy (Gate::authorize).
 */
class MedicationController extends Controller
{
    /**
     * GET /api/patients/{patient}/medications : list the patient's medications.
     */
    public function index(User $patient): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', [Medication::class, $patient]);

        $medications = $patient->medications()
            ->orderBy('status')   // "active" before "inactive"
            ->orderBy('name')
            ->get();

        return MedicationResource::collection($medications);
    }

    /**
     * POST /api/patients/{patient}/medications : add a medication, with its optional initial stock.
     */
    public function store(Request $request, User $patient, StockService $stock, SeuilAutomatique $seuils): JsonResponse
    {
        Gate::authorize('create', [Medication::class, $patient]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            // Type (pharmaceutical form) and a stock unit that suits it (App\Support\FormesMedicament)
            'form' => ['required', 'string', Rule::in(FormesMedicament::codes())],
            'dosage' => ['nullable', 'string', 'max:50'],
            'stock_unit' => ['required', 'string', Rule::in(FormesMedicament::unitesDeStock())],
            'minimum_threshold' => ['nullable', 'numeric', 'min:0', 'max:999999'],
            // Automatic threshold: "warn me X days before I run out" (computed from the treatments)
            'threshold_mode' => ['sometimes', 'string', Rule::in([Medication::THRESHOLD_MANUAL, Medication::THRESHOLD_AUTO])],
            'alert_days' => ['required_if:threshold_mode,auto', 'nullable', 'integer', 'between:' . SeuilAutomatique::JOURS_MIN . ',' . SeuilAutomatique::JOURS_MAX],
            'notes' => ['nullable', 'string', 'max:2000'],
            'initial_stock' => ['nullable', 'numeric', 'min:0', 'max:999999'],
        ], [
            'alert_days.required_if' => 'Indiquez combien de jours avant la fin du stock vous voulez être prévenu.',
            'alert_days.between' => 'Choisissez entre ' . SeuilAutomatique::JOURS_MIN . ' et ' . SeuilAutomatique::JOURS_MAX . ' jours.',
            'form.required' => 'Choisissez le type du médicament.',
            'form.in' => 'Ce type de médicament n’existe pas.',
            'stock_unit.in' => 'Cette unité de stock n’existe pas.',
        ]);

        $this->verifierUnitePourForme($data['form'], $data['stock_unit']);

        $initialStock = (float) ($data['initial_stock'] ?? 0);
        unset($data['initial_stock']); // not a column of medications

        $this->normaliserModeSeuil($data);
        $data['minimum_threshold'] = $data['minimum_threshold'] ?? 0; // auto: 0 until computed below

        $author = $request->user(); // the patient, or an authorized tutor

        // The medication and its initial stock are saved together, or not at all
        $medication = DB::transaction(function () use ($patient, $author, $data, $initialStock, $stock) {
            $medication = $patient->medications()->make($data); // patient_id filled by the relationship
            $medication->created_by = $author->id;
            $medication->save();

            if ($initialStock > 0) {
                $stock->addMovement($medication, StockMovement::TYPE_INITIAL, $initialStock, $author, null, 'Stock initial');
            }

            return $medication;
        });

        ActivityLogger::log(
            $author,
            $patient->id,
            'medication.created',
            $medication,
            trim('Médicament ajouté : ' . $medication->name . ' ' . ($medication->dosage ?? '')),
            ['initial_stock' => $initialStock]
        );

        // A tutor added it: the patient is told (bell with details, generic push)
        PatientDataChangedNotification::sendIfByOther($author, $patient->id, 'medication.created', $medication->name . ' ' . ($medication->dosage ?? ''));

        // Automatic mode: computed now (0 until a treatment is added, then updated by each treatment change)
        $seuils->recalculer($medication);

        return (new MedicationResource($medication->refresh()))
            ->response()
            ->setStatusCode(201);
    }

    /**
     * GET /api/medications/{medication} : view one medication.
     */
    public function show(Medication $medication): MedicationResource
    {
        Gate::authorize('view', $medication);

        return new MedicationResource($medication);
    }

    /**
     * PATCH /api/medications/{medication} : edit the information (never the stock).
     */
    public function update(Request $request, Medication $medication, AlertService $alerts, SeuilAutomatique $seuils): MedicationResource
    {
        Gate::authorize('update', $medication);

        // "sometimes" = only check the fields that were actually sent
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'form' => ['sometimes', 'required', 'string', Rule::in(FormesMedicament::codes())],
            'dosage' => ['sometimes', 'nullable', 'string', 'max:50'],
            'stock_unit' => ['sometimes', 'required', 'string', 'max:30'],
            'minimum_threshold' => ['sometimes', 'required', 'numeric', 'min:0', 'max:999999'],
            'threshold_mode' => ['sometimes', 'string', Rule::in([Medication::THRESHOLD_MANUAL, Medication::THRESHOLD_AUTO])],
            'alert_days' => ['required_if:threshold_mode,auto', 'nullable', 'integer', 'between:' . SeuilAutomatique::JOURS_MIN . ',' . SeuilAutomatique::JOURS_MAX],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ], [
            'alert_days.required_if' => 'Indiquez combien de jours avant la fin du stock vous voulez être prévenu.',
            'alert_days.between' => 'Choisissez entre ' . SeuilAutomatique::JOURS_MIN . ' et ' . SeuilAutomatique::JOURS_MAX . ' jours.',
        ]);

        if (array_key_exists('threshold_mode', $data)) {
            $this->normaliserModeSeuil($data);
        }

        // The stock unit cannot change once stock has been recorded (30 tablets must not become 30 ml)
        if (isset($data['stock_unit'])
            && $data['stock_unit'] !== $medication->stock_unit
            && $medication->stockMovements()->exists()) {
            throw ValidationException::withMessages([
                'stock_unit' => ["L'unité de stock ne peut plus être modifiée : des mouvements de stock existent déjà."],
            ]);
        }

        // A new unit must come from the list; an old free-text unit (created before the list) may stay
        if (isset($data['stock_unit']) && $data['stock_unit'] !== $medication->stock_unit
            && ! in_array($data['stock_unit'], FormesMedicament::unitesDeStock(), true)) {
            throw ValidationException::withMessages(['stock_unit' => ['Cette unité de stock n’existe pas.']]);
        }

        // The type and the unit must still go together after the change
        $this->verifierUnitePourForme(
            $data['form'] ?? $medication->form,
            $data['stock_unit'] ?? $medication->stock_unit
        );

        $avant = $medication->only(array_keys($data)); // values before the change, for the journal

        $medication->update($data);

        // Automatic mode: recompute from the treatments (this also updates the alert)
        $seuils->recalculer($medication);

        // The threshold may have changed: create or resolve the "low stock" alert
        $alerts->syncLowStock($medication);

        ActivityLogger::log(
            $request->user(),
            $medication->patient_id,
            'medication.updated',
            $medication,
            'Médicament modifié : ' . $medication->name,
            ['before' => $avant, 'after' => $data]
        );

        PatientDataChangedNotification::sendIfByOther($request->user(), $medication->patient_id, 'medication.updated', $medication->name . ' ' . ($medication->dosage ?? ''));

        return new MedicationResource($medication);
    }

    /**
     * PATCH /api/medications/{medication}/deactivate : the "Retirer" button.
     * The medication is kept (with its history), but marked as inactive.
     */
    public function deactivate(Request $request, Medication $medication, AlertService $alerts): MedicationResource
    {
        Gate::authorize('deactivate', $medication);

        $medication->status = Medication::STATUS_INACTIVE;
        $medication->save();

        // A withdrawn medication no longer needs a "low stock" alert
        $alerts->syncLowStock($medication);

        ActivityLogger::log(
            $request->user(),
            $medication->patient_id,
            'medication.deactivated',
            $medication,
            'Médicament retiré : ' . $medication->name
        );

        PatientDataChangedNotification::sendIfByOther($request->user(), $medication->patient_id, 'medication.deactivated', $medication->name . ' ' . ($medication->dosage ?? ''));

        return new MedicationResource($medication);
    }

    /**
     * "30 mL of tablets" is refused: the unit must be one offered for this type.
     * Medications created before the list (form empty or old free text) are not blocked.
     */
    private function verifierUnitePourForme(?string $forme, ?string $unite): void
    {
        if ($forme === null || $unite === null || ! in_array($forme, FormesMedicament::codes(), true)) {
            return;
        }

        if (! in_array($unite, FormesMedicament::unitesDeStock(), true)) {
            return; // old free-text unit: kept as it is
        }

        if (! FormesMedicament::uniteAutorisee($forme, $unite)) {
            throw ValidationException::withMessages([
                'stock_unit' => ['Cette unité ne correspond pas au type choisi. Unités possibles : '
                    . implode(', ', FormesMedicament::UNITES_PAR_FORME[$forme]) . '.'],
            ]);
        }
    }

    /**
     * Manual mode: the typed threshold is kept and alert_days is cleared.
     * Automatic mode: the typed threshold is ignored (SeuilAutomatique computes it).
     */
    private function normaliserModeSeuil(array &$data): void
    {
        $mode = $data['threshold_mode'] ?? Medication::THRESHOLD_MANUAL;
        $data['threshold_mode'] = $mode;

        if ($mode === Medication::THRESHOLD_AUTO) {
            unset($data['minimum_threshold']);
        } else {
            $data['alert_days'] = null;
        }
    }
}
