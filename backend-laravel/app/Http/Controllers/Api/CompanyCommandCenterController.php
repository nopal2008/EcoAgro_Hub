<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Models\FieldVisit;
use App\Models\SeasonalCalendar;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CompanyCommandCenterController extends Controller
{
    public function __construct(private readonly PlotAccessService $access) {}

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->hasAnyRole(['agronomist', 'company_admin', 'super_admin']), 403);
        abort_if(! $user->hasRole('super_admin') && ! $user->company_id, 403);

        $plots = $this->access->visiblePlots($user)
            ->with('company')
            ->withCount([
                'alerts as unresolved_alerts_count' => fn ($alerts) => $alerts->where('is_resolved', false),
            ])
            ->orderBy('plot_name')
            ->get();
        $plotIds = $plots->modelKeys();

        return response()->json([
            'company_id' => $user->hasRole('super_admin') ? null : $user->company_id,
            'plots' => $plots,
            'incident_feed' => Alert::query()
                ->with('landPlot')
                ->whereIn('land_plot_id', $plotIds)
                ->where('is_resolved', false)
                ->latest()
                ->limit(30)
                ->get(),
            'upcoming_field_visits' => FieldVisit::query()
                ->with(['landPlot', 'requester', 'assignedOfficer'])
                ->whereIn('land_plot_id', $plotIds)
                ->whereIn('status', ['requested', 'scheduled'])
                ->orderByRaw('scheduled_at IS NULL')
                ->orderBy('scheduled_at')
                ->limit(30)
                ->get(),
            'projected_harvest_tons' => SeasonalCalendar::query()
                ->whereIn('land_plot_id', $plotIds)
                ->whereIn('offtaker_status', ['planned', 'confirmed'])
                ->sum('estimated_yield_tons'),
        ]);
    }
}
