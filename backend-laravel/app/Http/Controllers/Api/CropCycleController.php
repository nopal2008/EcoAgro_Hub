<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\Crop;
use App\Models\CropCycle;
use App\Models\CyclePhasePlan;
use App\Services\PlotAccessService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CropCycleController extends Controller
{
    public function __construct(private readonly PlotAccessService $plotAccess) {}

    public function store(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        $hasActive = $plotModel->cropCycles()->where('status', 'active')->exists();
        if ($hasActive) {
            throw new ProblemException(
                'active_cycle_exists',
                409,
                'Blok lahan ini masih memiliki siklus tanam aktif. Tutup siklus sebelumnya terlebih dahulu.',
                'Active Cycle Exists'
            );
        }

        $data = $request->validate([
            'crop_id' => ['required', 'exists:crops,id'],
            'planting_date' => ['required', 'date'],
        ]);

        $crop = Crop::query()->findOrFail($data['crop_id']);
        $plantingDate = Carbon::parse($data['planting_date'])->startOfDay();
        $duration = max(14, (int) $crop->growth_duration_days);
        $harvestDate = $plantingDate->copy()->addDays($duration);

        $cycle = CropCycle::query()->create([
            'land_plot_id' => $plotModel->id,
            'crop_id' => $crop->id,
            'status' => 'active',
            'current_phase' => 'tillage',
            'planting_date' => $plantingDate->toDateString(),
            'estimated_harvest_date' => $harvestDate->toDateString(),
            'estimated_yield_tons' => null, // never fabricate until validated yield factors exist
            'offtaker_status' => 'planned',
        ]);

        $plans = [
            ['phase' => 'tillage', 'planned_start' => $plantingDate->copy()->subDays(14), 'planned_end' => $plantingDate->copy()->subDay()],
            ['phase' => 'planting', 'planned_start' => $plantingDate->copy(), 'planned_end' => $plantingDate->copy()->addDays(14)],
            ['phase' => 'maintenance', 'planned_start' => $plantingDate->copy()->addDays(15), 'planned_end' => $harvestDate->copy()->subDays(7)],
            ['phase' => 'harvest', 'planned_start' => $harvestDate->copy()->subDays(6), 'planned_end' => $harvestDate->copy()],
        ];

        foreach ($plans as $plan) {
            CyclePhasePlan::query()->create([
                'crop_cycle_id' => $cycle->id,
                'phase' => $plan['phase'],
                'planned_start' => $plan['planned_start']->toDateString(),
                'planned_end' => $plan['planned_end']->toDateString(),
            ]);
        }

        return response()->json($cycle->load(['crop', 'phases']), 201);
    }

    public function updatePhase(Request $request, string $cycle): JsonResponse
    {
        $model = CropCycle::query()->byIdentifier($cycle)->with('phases')->firstOrFail();
        $this->plotAccess->findVisiblePlotOrFail($request->user(), $model->land_plot_id);

        $data = $request->validate([
            'phase' => ['required', 'in:tillage,planting,maintenance,harvest'],
            'status' => ['sometimes', 'in:active,closed'],
            'actual_harvest_date' => ['nullable', 'date'],
            'actual_yield_tons' => ['nullable', 'numeric', 'min:0'],
        ]);

        $model->update([
            'current_phase' => $data['phase'],
            'status' => $data['status'] ?? $model->status,
            'actual_harvest_date' => $data['actual_harvest_date'] ?? $model->actual_harvest_date,
            'actual_yield_tons' => $data['actual_yield_tons'] ?? $model->actual_yield_tons,
        ]);

        CyclePhasePlan::query()
            ->where('crop_cycle_id', $model->id)
            ->where('phase', $data['phase'])
            ->update(['actual_start' => now()->toDateString()]);

        return response()->json($model->fresh(['crop', 'phases']));
    }

    public function calendar(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        $activeCycle = $plotModel->cropCycles()
            ->where('status', 'active')
            ->with(['crop', 'phases', 'logisticsJobs'])
            ->first();

        $rainfallOutlook = $plotModel->weatherSnapshots()
            ->orderByDesc('fetched_at')
            ->limit(16)
            ->get(['source', 'valid_at', 'fetched_at', 'rainfall_mm', 'rain_probability_pct', 'season_phase']);

        return response()->json([
            'plot_public_id' => $plotModel->public_id,
            'active_cycle' => $activeCycle,
            'phases' => $activeCycle?->phases ?? [],
            'logistics_jobs' => $activeCycle?->logisticsJobs ?? [],
            'rainfall_outlook' => $rainfallOutlook,
        ]);
    }
}
