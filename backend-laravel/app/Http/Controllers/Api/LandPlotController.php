<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePlotRequest;
use App\Services\ExternalApiService;
use App\Services\LandPlotService;
use App\Services\PlotAccessService;
use App\Services\PlotDashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LandPlotController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $access,
        private readonly LandPlotService $plots,
        private readonly PlotDashboardService $dashboard,
        private readonly ExternalApiService $externalApi
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = $this->access->visiblePlots($request->user())->with('company');

        // PRD M3 (BE-PLOT-03): GET /plots?bbox=minLng,minLat,maxLng,maxLat returns GeoJSON FeatureCollection
        if ($request->filled('bbox')) {
            $parts = array_map('floatval', explode(',', (string) $request->query('bbox')));
            if (count($parts) === 4) {
                [$minLng, $minLat, $maxLng, $maxLat] = $parts;
                $plots = $query
                    ->whereBetween('center_lng', [$minLng, $maxLng])
                    ->whereBetween('center_lat', [$minLat, $maxLat])
                    ->get();

                return response()->json([
                    'type' => 'FeatureCollection',
                    'features' => $plots->map(fn ($p) => [
                        'type' => 'Feature',
                        'geometry' => $p->geojson_polygon,
                        'properties' => [
                            'id' => $p->id,
                            'public_id' => $p->public_id,
                            'plot_name' => $p->plot_name,
                            'area_hectares' => (float) $p->area_hectares,
                            'active_mode' => $p->active_mode,
                            'risk_status' => $p->risk_status,
                        ],
                    ])->values(),
                ]);
            }
        }

        return response()->json($query->latest()->paginate(20));
    }

    public function store(StorePlotRequest $request): JsonResponse
    {
        $result = $this->plots->create($request->user(), $request->validated());

        return response()->json($result, 201);
    }

    public function show(Request $request, string $plot): JsonResponse
    {
        return response()->json(
            $this->access->findVisiblePlotOrFail($request->user(), $plot)
        );
    }

    public function switchMode(Request $request, string $plot): JsonResponse
    {
        $data = $request->validate(['mode' => ['required', 'in:api,iot']]);
        $user = $request->user();
        abort_unless($user->hasRole('super_admin') || $user->hasRole('client'), 403);

        $landPlot = $this->access->findVisiblePlotOrFail($user, $plot);
        $landPlot->update(['active_mode' => $data['mode']]);

        return response()->json(['plot' => $landPlot->refresh()]);
    }

    public function dashboard(Request $request, string $plot): JsonResponse
    {
        $data = $request->validate(['mode' => ['sometimes', 'in:api,iot']]);
        $landPlot = $this->access->findVisiblePlotOrFail($request->user(), $plot);
        $mode = $data['mode'] ?? $landPlot->active_mode;

        return response()->json($this->dashboard->build($landPlot, $mode));
    }

    public function syncWeather(Request $request, string $plot): JsonResponse
    {
        $landPlot = $this->access->findVisiblePlotOrFail($request->user(), $plot);
        $result = $this->externalApi->syncWeather($landPlot);
        $status = $result['synced_count'] > 0 ? 200 : 502;

        return response()->json($result, $status);
    }
}
