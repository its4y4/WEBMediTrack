<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\MedicationResource;
use App\Models\Medication;
use App\Models\StockMovement;
use App\Models\User;
use App\Notifications\PatientDataChangedNotification;
use App\Services\ActivityLogger;
use App\Services\AlertService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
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
    public function store(Request $request, User $patient, StockService $stock): JsonResponse
    {
        Gate::authorize('create', [Medication::class, $patient]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'form' => ['nullable', 'string', 'max:50'],
            'dosage' => ['nullable', 'string', 'max:50'],
            'stock_unit' => ['required', 'string', 'max:30'],
            'minimum_threshold' => ['nullable', 'numeric', 'min:0', 'max:999999'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'initial_stock' => ['nullable', 'numeric', 'min:0', 'max:999999'],
        ]);

        $initialStock = (float) ($data['initial_stock'] ?? 0);
        unset($data['initial_stock']); // not a column of medications

        $data['minimum_threshold'] = $data['minimum_threshold'] ?? 0;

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
    public function update(Request $request, Medication $medication, AlertService $alerts): MedicationResource
    {
        Gate::authorize('update', $medication);

        // "sometimes" = only check the fields that were actually sent
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'form' => ['sometimes', 'nullable', 'string', 'max:50'],
            'dosage' => ['sometimes', 'nullable', 'string', 'max:50'],
            'stock_unit' => ['sometimes', 'required', 'string', 'max:30'],
            'minimum_threshold' => ['sometimes', 'required', 'numeric', 'min:0', 'max:999999'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        // The stock unit cannot change once stock has been recorded (30 tablets must not become 30 ml)
        if (isset($data['stock_unit'])
            && $data['stock_unit'] !== $medication->stock_unit
            && $medication->stockMovements()->exists()) {
            throw ValidationException::withMessages([
                'stock_unit' => ["L'unité de stock ne peut plus être modifiée : des mouvements de stock existent déjà."],
            ]);
        }

        $avant = $medication->only(array_keys($data)); // values before the change, for the journal

        $medication->update($data);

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
}