<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\CareRelationship;
use App\Models\SupervisorAssignment;
use App\Models\User;

/**
 * "Exporter mes données": everything MediTrack keeps about the logged-in user,
 * as one readable JSON file (right of access and data portability).
 *
 * Rules:
 *  - only the user's OWN data: never the email, phone or ids of other people
 *    (a tutor or supervisor appears by name only, as in the app)
 *  - never the password hash, tokens or technical columns
 *  - statuses are translated into French words so the file is readable
 */
class ExportDonnees
{
    private const STATUTS = [
        'active' => 'actif',
        'inactive' => 'retiré',
        'ended' => 'terminé',
        'pending' => 'en attente',
        'revoked' => 'terminé',
        'taken' => 'prise',
        'skipped' => 'non prise',
        'missed' => 'oubliée',
        'new' => 'nouvelle',
        'reviewed' => 'examinée',
        'resolved' => 'résolue',
    ];

    public function pour(User $user): array
    {
        $donnees = [
            'a_propos' => 'Export de vos données MediTrack. Ce fichier contient uniquement vos propres informations. '
                . 'Il ne constitue pas un dossier médical et ne remplace pas l’avis de votre médecin ou pharmacien.',
            'exporte_le' => now()->toIso8601String(),
            'compte' => [
                'nom' => $user->name,
                'email' => $user->email,
                'telephone' => $user->phone,
                'langue' => $user->language,
                'role' => match ($user->role) {
                    User::ROLE_PATIENT => 'patient',
                    User::ROLE_TUTOR => 'tuteur',
                    default => 'superviseur',
                },
                'cree_le' => $user->created_at?->toIso8601String(),
                'email_confirme_le' => $user->email_verified_at?->toIso8601String(),
            ],
        ];

        if ($user->isPatient()) {
            return $donnees + $this->donneesPatient($user);
        }

        if ($user->isTutor()) {
            $donnees['patients_accompagnes'] = CareRelationship::with('patient:id,name')
                ->where('tutor_id', $user->id)
                ->orderBy('created_at')
                ->get()
                ->map(fn (CareRelationship $lien) => [
                    'patient' => $lien->patient?->name,
                    'statut' => $this->statut($lien->status),
                    'autorisations' => $this->autorisations($lien),
                    'debut' => $lien->authorized_at?->toIso8601String(),
                    'fin' => $lien->revoked_at?->toIso8601String(),
                ])->values()->all();
        }

        return $donnees;
    }

    private function donneesPatient(User $user): array
    {
        $medicaments = $user->medications()
            ->with(['treatmentSchedules.scheduleTimes', 'treatmentSchedules.doseRecords', 'stockMovements'])
            ->orderBy('name')
            ->get();

        return [
            'medicaments' => $medicaments->map(fn ($medicament) => [
                'nom' => $medicament->name,
                'forme' => $medicament->form,
                'dosage' => $medicament->dosage,
                'unite_de_stock' => $medicament->stock_unit,
                'stock_actuel' => (float) $medicament->current_stock,
                'seuil_stock_faible' => (float) $medicament->minimum_threshold,
                'seuil_automatique' => $medicament->threshold_mode === 'auto',
                'jours_avant_alerte' => $medicament->alert_days,
                'statut' => $this->statut($medicament->status),
                'notes' => $medicament->notes,
                'ajoute_le' => $medicament->created_at?->toIso8601String(),
                'traitements' => $medicament->treatmentSchedules->sortBy('start_date')->map(fn ($traitement) => [
                    'debut' => $traitement->start_date?->toDateString(),
                    'fin' => $traitement->end_date?->toDateString(),
                    'quantite_par_prise' => (float) $traitement->quantity_per_dose,
                    'tous_les_n_jours' => $traitement->interval_days,
                    'horaires' => $traitement->scheduleTimes->pluck('intake_time')->sort()->values()->all(),
                    'consignes' => $traitement->instructions,
                    'statut' => $this->statut($traitement->status),
                    'prises' => $traitement->doseRecords->sortBy('scheduled_at')->map(fn ($prise) => [
                        'prevue_le' => $prise->scheduled_at?->toIso8601String(),
                        'quantite' => (float) $prise->planned_quantity,
                        'statut' => $this->statut($prise->status),
                        'confirmee_le' => $prise->confirmed_at?->toIso8601String(),
                        'note' => $prise->note,
                    ])->values()->all(),
                ])->values()->all(),
                'mouvements_de_stock' => $medicament->stockMovements->sortBy('moved_at')->map(fn ($mouvement) => [
                    'date' => $mouvement->moved_at?->toIso8601String(),
                    'type' => $mouvement->type,
                    'quantite' => (float) $mouvement->quantity_change,
                    'note' => $mouvement->note,
                ])->values()->all(),
            ])->values()->all(),

            'alertes' => $user->alerts()->with('medication:id,name')->orderBy('created_at')->get()
                ->map(fn ($alerte) => [
                    'date' => $alerte->created_at?->toIso8601String(),
                    'type' => $alerte->type,
                    'importance' => $alerte->severity,
                    'medicament' => $alerte->medication?->name,
                    'message' => $alerte->message,
                    'statut' => $this->statut($alerte->status),
                    'examinee_le' => $alerte->reviewed_at?->toIso8601String(),
                    'commentaire' => $alerte->review_comment,
                    'resolue_le' => $alerte->resolved_at?->toIso8601String(),
                ])->values()->all(),

            'accompagnants' => CareRelationship::with('tutor:id,name')
                ->where('patient_id', $user->id)->orderBy('created_at')->get()
                ->map(fn (CareRelationship $lien) => [
                    'tuteur' => $lien->tutor?->name,
                    'statut' => $this->statut($lien->status),
                    'autorisations' => $this->autorisations($lien),
                    'debut' => $lien->authorized_at?->toIso8601String(),
                    'fin' => $lien->revoked_at?->toIso8601String(),
                ])->values()->all(),

            'superviseurs' => SupervisorAssignment::with('supervisor:id,name')
                ->where('patient_id', $user->id)->orderBy('assigned_at')->get()
                ->map(fn (SupervisorAssignment $affectation) => [
                    'superviseur' => $affectation->supervisor?->name,
                    'statut' => $this->statut($affectation->status),
                    'debut' => $affectation->assigned_at?->toIso8601String(),
                    'fin' => $affectation->ended_at?->toIso8601String(),
                ])->values()->all(),

            'journal' => ActivityLog::where('patient_id', $user->id)->orderBy('created_at')->get()
                ->map(fn (ActivityLog $ligne) => [
                    'date' => $ligne->created_at?->toIso8601String(),
                    'action' => $ligne->description ?? $ligne->action,
                ])->values()->all(),
        ];
    }

    private function statut(?string $statut): ?string
    {
        return $statut === null ? null : (self::STATUTS[$statut] ?? $statut);
    }

    // The 4 permissions in plain words, only those granted
    private function autorisations(CareRelationship $lien): array
    {
        return collect([
            CareRelationship::PERM_CONFIRM_DOSES => 'confirmer les prises',
            CareRelationship::PERM_MANAGE_MEDICATIONS => 'gérer les médicaments',
            CareRelationship::PERM_MANAGE_TREATMENTS => 'gérer les traitements',
            CareRelationship::PERM_MANAGE_STOCK => 'ajouter du stock',
        ])->filter(fn ($libelle, $champ) => (bool) $lien->{$champ})->values()->all();
    }
}
