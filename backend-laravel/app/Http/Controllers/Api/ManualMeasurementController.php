<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ManualMeasurement;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManualMeasurementController extends Controller
{
    public function __construct(private readonly PlotAccessService $plotAccess) {}

    public function index(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        return response()->json([
            'data' => $plotModel->manualMeasurements()
                ->with('measuredBy:id,public_id,name')
                ->latest('measured_at')
                ->limit(100)
                ->get(),
        ]);
    }

    public function store(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        $data = $request->validate([
            'method' => ['required', 'in:test_kit,lab,handheld_meter'],
            'soil_ph' => ['required', 'numeric', 'between:0,14'],
            'measured_at' => ['required', 'date', 'before_or_equal:now'],
            'lab_reference' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $measurement = ManualMeasurement::query()->create(array_merge($data, [
            'land_plot_id' => $plotModel->id,
            'measured_by_id' => $request->user()->id,
        ]));

        return response()->json($measurement, 201);
    }
}
