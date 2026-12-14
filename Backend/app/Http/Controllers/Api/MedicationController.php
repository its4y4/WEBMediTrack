<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Response;

class MedicationController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $patientId = $this->identifiantPatient($request);

        $donnees = $request->validate([
            ...$this->reglesFiche(),
            'stock_unit' => ['required', 'string', 'max:30'],
            'current_stock' => ['required', 'numeric', 'decimal:0,2', 'between:0,999999.99'],
        ]);

        $maintenant = now();
        $id = DB::table('medications')->insertGetId([
            ...$donnees,
            'patient_id' => $patientId,
            'created_by' => $patientId,
            'status' => 'active',
            'created_at' => $maintenant,
            'updated_at' => $maintenant,
        ]);

        return response()->json(['id' => $id], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $patientId = $this->identifiantPatient($request);
        $donnees = $request->validate($this->reglesFiche());

        $fiche = DB::table('medications')
            ->where('id', $id)
            ->where('patient_id', $patientId)
            ->where('status', 'active');

        $lignesModifiees = $fiche->update([
            ...$donnees,
            'updated_at' => now(),
        ]);

        abort_if($lignesModifiees === 0 && !$fiche->exists(), 404);

        return response()->json(['id' => $id]);
    }
    public function destroy(Request $request, int $id): Response
    {
        $patientId = $this->identifiantPatient($request);

        $fiche = DB::table('medications')
            ->where('id', $id)
            ->where('patient_id', $patientId);

        $lignesModifiees = (clone $fiche)
            ->where('status', 'active')
            ->update([
                'status' => 'inactive',
                'updated_at' => now(),
            ]);

        abort_if($lignesModifiees === 0 && !$fiche->exists(), 404);

        return response()->noContent();
    }

    private function identifiantPatient(Request $request): int
    {
        $patient = $request->user();
        $role = strtolower((string) $patient->getRawOriginal('role'));
        abort_unless($role === 'patient', 403, 'Cette action est réservée aux patients.');

        return (int) $patient->id;
    }

    private function reglesFiche(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'dosage' => ['nullable', 'string', 'max:50'],
            'minimum_threshold' => ['required', 'numeric', 'decimal:0,2', 'between:0,999999.99'],
        ];
    }
}
