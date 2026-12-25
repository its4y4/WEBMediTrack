<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CareRelationship;
use App\Models\SupervisorAssignment;
use App\Models\User;
use App\Services\CareLinkService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Patient-tutor links (feature B). The rules are in CareRelationshipPolicy (who)
 * and CareLinkService (what happens). Only the 3 visible permissions are ever sent.
 */
class CareLinkController extends Controller
{
    /**
     * GET /api/care-links
     *  - patient : my tutors (pending + active) and my supervisors (read-only)
     *  - tutor   : my invitations (pending) and my patients (active)
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->isPatient()) {
            $tutors = CareRelationship::with('tutor:id,name,email')
                ->where('patient_id', $user->id)
                ->whereIn('status', [CareRelationship::STATUS_PENDING, CareRelationship::STATUS_ACTIVE])
                ->orderByDesc('created_at')
                ->get()
                ->map(fn (CareRelationship $link) => [
                    ...$this->present($link),
                    'tutor' => ['name' => $link->tutor->name, 'email' => $link->tutor->email],
                ]);

            $supervisors = SupervisorAssignment::with('supervisor:id,name')
                ->where('patient_id', $user->id)
                ->where('status', SupervisorAssignment::STATUS_ACTIVE)
                ->get()
                ->map(fn (SupervisorAssignment $assignment) => [
                    'name' => $assignment->supervisor->name,
                    'assigned_at' => $assignment->assigned_at?->toIso8601String(),
                ]);

            return response()->json(['data' => ['tutors' => $tutors, 'supervisors' => $supervisors]]);
        }

        abort_unless($user->isTutor(), 403, 'Accès réservé aux patients et aux tuteurs.');

        $links = CareRelationship::with('patient:id,name')
            ->where('tutor_id', $user->id)
            ->whereIn('status', [CareRelationship::STATUS_PENDING, CareRelationship::STATUS_ACTIVE])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (CareRelationship $link) => [
                ...$this->present($link),
                // id: lets the tutor's patient card find its own link (already known via /accompagnement/patients)
                // no email: the tutor does not need it
                'patient' => ['id' => $link->patient->id, 'name' => $link->patient->name],
            ]);

        return response()->json(['data' => ['links' => $links]]);
    }

    /**
     * POST /api/care-links : the patient invites a tutor by email.
     */
    public function store(Request $request, CareLinkService $links): JsonResponse
    {
        $patient = $request->user();
        abort_unless($patient->isPatient(), 403, 'Seul un patient peut inviter un accompagnant.');

        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            ...$this->permissionRules(required: false),
        ]);

        $link = $links->invite($patient, $data['email'], $data['permissions'] ?? []);

        return response()->json([
            'message' => 'Invitation envoyée.',
            'data' => $this->present($link),
        ], 201);
    }

    /**
     * PATCH /api/care-links/{careLink}/permissions : the patient changes the permissions.
     */
    public function updatePermissions(Request $request, CareRelationship $careLink, CareLinkService $links): JsonResponse
    {
        Gate::authorize('updatePermissions', $careLink);

        $data = $request->validate($this->permissionRules(required: true));

        $link = $links->updatePermissions($careLink, $data['permissions'], $request->user());

        return response()->json([
            'message' => 'Autorisations enregistrées.',
            'data' => $this->present($link),
        ]);
    }

    /**
     * POST /api/care-links/{careLink}/accept : the tutor accepts.
     */
    public function accept(Request $request, CareRelationship $careLink, CareLinkService $links): JsonResponse
    {
        Gate::authorize('respond', $careLink);

        $link = $links->accept($careLink, $request->user());

        return response()->json(['message' => 'Invitation acceptée.', 'data' => $this->present($link)]);
    }

    /**
     * POST /api/care-links/{careLink}/decline : the tutor declines.
     */
    public function decline(Request $request, CareRelationship $careLink, CareLinkService $links): JsonResponse
    {
        Gate::authorize('respond', $careLink);

        $link = $links->decline($careLink, $request->user());

        return response()->json(['message' => 'Invitation refusée.', 'data' => $this->present($link)]);
    }

    /**
     * POST /api/care-links/{careLink}/revoke : the patient revokes, or the tutor leaves.
     */
    public function revoke(Request $request, CareRelationship $careLink, CareLinkService $links): JsonResponse
    {
        Gate::authorize('revoke', $careLink);

        $link = $links->revoke($careLink, $request->user());

        return response()->json(['message' => 'Accompagnement terminé.', 'data' => $this->present($link)]);
    }

    /**
     * "array:..." refuses any key outside the 4 visible permissions with a 422.
     */
    private function permissionRules(bool $required): array
    {
        $presence = $required ? 'required' : 'sometimes';
        $rules = ['permissions' => [$presence, 'array:' . implode(',', CareLinkService::VISIBLE_PERMISSIONS)]];

        foreach (CareLinkService::VISIBLE_PERMISSIONS as $permission) {
            $rules['permissions.' . $permission] = [$presence, 'boolean'];
        }

        return $rules;
    }

    /**
     * What the app receives about a link: the 4 visible permissions, never ids of other users.
     */
    private function present(CareRelationship $link): array
    {
        $permissions = [];

        foreach (CareLinkService::VISIBLE_PERMISSIONS as $permission) {
            $permissions[$permission] = (bool) $link->{$permission};
        }

        return [
            'id' => $link->id,
            'status' => $link->status,
            'permissions' => $permissions,
            'authorized_at' => $link->authorized_at?->toIso8601String(),
            'created_at' => $link->created_at?->toIso8601String(),
        ];
    }
}
