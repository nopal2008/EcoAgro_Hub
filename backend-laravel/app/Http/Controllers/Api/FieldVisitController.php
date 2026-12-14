<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreFieldVisitRequest;
use App\Http\Requests\UpdateFieldVisitRequest;
use App\Models\FieldVisit;
use App\Models\User;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FieldVisitController extends Controller
{
    public function __construct(private readonly PlotAccessService $access) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = FieldVisit::query()->with(['landPlot', 'requester', 'assignedOfficer']);

        if (! $user->hasRole('super_admin') && $user->hasAnyRole(['agronomist', 'company_admin'])) {
            abort_if(! $user->company_id, 403);
            $query->whereHas('landPlot', fn ($plots) => $plots->where('company_id', $user->company_id));
        } elseif (! $user->hasRole('super_admin')) {
            $query->where('requested_by', $user->id);
        }

        return response()->json($query->latest()->paginate(30));
    }

    public function store(StoreFieldVisitRequest $request): JsonResponse
    {
        $plotId = (int) $request->validated('land_plot_id');
        $this->access->findVisiblePlotOrFail($request->user(), $plotId);
        $visit = FieldVisit::query()->create([
            'land_plot_id' => $plotId,
            'requested_by' => $request->user()->id,
            'purpose' => $request->validated('purpose'),
            'status' => 'requested',
        ]);

        return response()->json(['field_visit' => $visit], 201);
    }

    public function update(UpdateFieldVisitRequest $request, int $visit): JsonResponse
    {
        $fieldVisit = FieldVisit::query()->with('landPlot')->findOrFail($visit);
        $this->access->findVisiblePlotOrFail($request->user(), (int) $fieldVisit->land_plot_id);
        $user = $request->user();
        $status = $request->validated('status');

        if ($status === 'scheduled') {
            abort_unless($user->hasAnyRole(['agronomist', 'company_admin', 'super_admin']), 403);
            $officer = User::query()->findOrFail($request->validated('assigned_officer_id'));
            abort_unless(
                $user->hasRole('super_admin')
                || ($officer->company_id !== null
                    && (int) $officer->company_id === (int) $fieldVisit->landPlot->company_id
                    && $officer->hasAnyRole(['agronomist', 'company_admin'])),
                403
            );
            $scheduledAt = \Carbon\Carbon::parse($request->validated('scheduled_at'));
            $conflict = FieldVisit::query()
                ->where('assigned_officer_id', $officer->id)
                ->where('id', '!=', $fieldVisit->id)
                ->where('status', 'scheduled')
                ->whereBetween('scheduled_at', [
                    $scheduledAt->copy()->subHours(2),
                    $scheduledAt->copy()->addHours(2),
                ])
                ->exists();

            if ($conflict) {
                throw new \App\Exceptions\ProblemException(
                    'officer_double_booked',
                    409,
                    'Petugas sudah memiliki jadwal kunjungan lain dalam rentang ±2 jam dari waktu yang dipilih.',
                    'Schedule Conflict'
                );
            }

            $fieldVisit->update([
                'status' => $status,
                'scheduled_at' => $scheduledAt,
                'assigned_officer_id' => $officer->id,
            ]);
        } elseif ($status === 'completed') {
            abort_unless(
                $user->hasAnyRole(['agronomist', 'company_admin', 'super_admin'])
                && ($user->hasRole('super_admin') || $fieldVisit->assigned_officer_id === $user->id),
                403
            );
            $fieldVisit->update([
                'status' => $status,
                'officer_notes' => $request->validated('officer_notes'),
            ]);
        } else {
            abort_unless(
                $user->hasRole('super_admin')
                || $fieldVisit->requested_by === $user->id
                || $user->hasAnyRole(['agronomist', 'company_admin']),
                403
            );
            abort_if(in_array($fieldVisit->status, ['completed', 'cancelled'], true), 409);
            $fieldVisit->update(['status' => 'cancelled']);
        }

        return response()->json(['field_visit' => $fieldVisit->refresh()]);
    }
}
