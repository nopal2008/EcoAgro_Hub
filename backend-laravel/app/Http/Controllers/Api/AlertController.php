<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Alert;
use App\Services\AlertEvaluatorService;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AlertController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $plotAccess,
        private readonly AlertEvaluatorService $evaluator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $visiblePlotIds = $this->plotAccess->visiblePlots($request->user())->pluck('id');

        $query = Alert::query()
            ->whereIn('land_plot_id', $visiblePlotIds)
            ->with('landPlot:id,public_id,plot_name');

        if ($request->filled('state')) {
            $query->where('state', $request->string('state'));
        }

        if ($request->filled('plot_id')) {
            $plot = $this->plotAccess->findVisiblePlotOrFail($request->user(), $request->string('plot_id')->toString());
            $query->where('land_plot_id', $plot->id);
        }

        return response()->json([
            'data' => $query->orderByDesc('opened_at')->orderByDesc('id')->limit(100)->get(),
        ]);
    }

    public function acknowledge(Request $request, string $alert): JsonResponse
    {
        $model = Alert::query()->byIdentifier($alert)->firstOrFail();
        $this->plotAccess->findVisiblePlotOrFail($request->user(), $model->land_plot_id);

        $model->update([
            'state' => 'acknowledged',
            'acknowledged_by_id' => $request->user()->id,
            'acknowledged_at' => now(),
        ]);

        return response()->json($model->fresh());
    }

    public function resolve(Request $request, string $alert): JsonResponse
    {
        $model = Alert::query()->byIdentifier($alert)->with('landPlot')->firstOrFail();
        $plot = $this->plotAccess->findVisiblePlotOrFail($request->user(), $model->land_plot_id);

        $model->update([
            'state' => 'resolved',
            'is_resolved' => true,
            'resolved_at' => now(),
        ]);

        $this->evaluator->syncPlotRiskStatus($plot);

        return response()->json($model->fresh());
    }
}
