<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ProblemException;
use App\Http\Controllers\Controller;
use App\Models\SensorReading;
use App\Services\AuditService;
use App\Services\DecisionEngineService;
use App\Services\PlotAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DecisionController extends Controller
{
    public function __construct(
        private readonly PlotAccessService $plotAccess,
        private readonly DecisionEngineService $engine,
        private readonly AuditService $audit,
    ) {}

    public function decisionSummary(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);
        $mode = $request->query('mode');

        return response()->json(
            $this->engine->buildDecisionSummary($plotModel, is_string($mode) ? $mode : null)
        );
    }

    public function runCalculation(Request $request, string $plot, string $kind): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);

        $run = match ($kind) {
            'dolomite' => $this->engine->runDolomite($plotModel, $request->user()),
            'spray_window' => $this->engine->runSprayWindow($plotModel, $request->user()),
            'crop_match' => $this->engine->runCropMatch($plotModel, $request->user()),
            'water_balance' => $this->engine->runWaterBalance($plotModel, $request->user()),
            'harvest_projection' => $this->engine->runHarvestProjection($plotModel, $request->user()),
            default => throw new ProblemException('unsupported_calculation_kind', 422, "Jenis kalkulasi '{$kind}' tidak didukung.", 'Invalid Kind'),
        };

        return response()->json($run, 201);
    }

    public function weather(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);
        $latest = $plotModel->weatherSnapshots()->latest('fetched_at')->first();
        $forecast = $plotModel->weatherSnapshots()
            ->where(function ($q): void {
                $q->where('valid_at', '>=', now()->subHours(3))
                    ->orWhere('fetched_at', '>=', now()->subHours(24));
            })
            ->orderBy('valid_at')
            ->limit(16)
            ->get();

        return response()->json([
            'source' => $latest?->source,
            'fetched_at' => $latest?->fetched_at?->toIso8601String(),
            'current' => $latest,
            'forecast_48h' => $forecast,
        ]);
    }

    public function weatherHistory(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);
        $query = $plotModel->weatherSnapshots()->orderByDesc('fetched_at');
        if ($request->filled('from')) {
            $query->where('fetched_at', '>=', $request->string('from'));
        }
        if ($request->filled('to')) {
            $query->where('fetched_at', '<=', $request->string('to'));
        }

        return response()->json(['data' => $query->limit(200)->get()]);
    }

    public function history(Request $request, string $plot): JsonResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);
        $metric = $request->string('metric', 'temp')->toString();
        $compareApi = $request->boolean('compare') || $request->query('compare') === 'api';

        if (! in_array($metric, ['temp', 'wind', 'ph'], true)) {
            throw new ProblemException('invalid_metric', 422, 'Parameter metric harus salah satu dari: temp, wind, ph.', 'Validation Failed');
        }

        $deviceIds = $plotModel->iotDevices()->pluck('id');
        $iotColumn = match ($metric) {
            'temp' => 'air_temp_c',
            'wind' => 'wind_speed_kmh',
            'ph' => 'soil_ph',
        };

        $iotQuery = SensorReading::query()
            ->whereIn('iot_device_id', $deviceIds)
            ->where('quality', 'ok')
            ->whereNotNull($iotColumn)
            ->orderBy('recorded_at');

        if ($request->filled('from')) {
            $iotQuery->where('recorded_at', '>=', $request->string('from'));
        }
        if ($request->filled('to')) {
            $iotQuery->where('recorded_at', '<=', $request->string('to'));
        }

        $iotSeries = $iotQuery->limit(500)->get()->map(fn ($r) => [
            'timestamp' => $r->recorded_at?->toIso8601String(),
            'value' => (float) $r->{$iotColumn},
            'source' => 'iot',
        ]);

        // PRD M16: Soil pH is NEVER compared with API data (APIs do not measure soil pH)
        $apiSeries = [];
        if ($compareApi && $metric !== 'ph') {
            $apiColumn = $metric === 'temp' ? 'temperature_c' : 'wind_speed_kmh';
            $apiQuery = $plotModel->weatherSnapshots()->whereNotNull($apiColumn)->orderBy('fetched_at');
            if ($request->filled('from')) {
                $apiQuery->where('fetched_at', '>=', $request->string('from'));
            }
            if ($request->filled('to')) {
                $apiQuery->where('fetched_at', '<=', $request->string('to'));
            }

            $apiSeries = $apiQuery->limit(500)->get()->map(fn ($w) => [
                'timestamp' => ($w->valid_at ?? $w->fetched_at)?->toIso8601String(),
                'value' => (float) $w->{$apiColumn},
                'source' => $w->source,
            ]);
        }

        return response()->json([
            'metric' => $metric,
            'api_comparison_available' => $metric !== 'ph',
            'iot_series' => $iotSeries,
            'api_series' => $apiSeries,
        ]);
    }

    public function exportCsv(Request $request, string $plot): StreamedResponse
    {
        $plotModel = $this->plotAccess->findVisiblePlotOrFail($request->user(), $plot);
        $deviceIds = $plotModel->iotDevices()->pluck('id');

        $this->audit->log($request->user(), 'plot.export_csv', 'plot', $plotModel->public_id);

        return response()->streamDownload(function () use ($deviceIds): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['recorded_at', 'soil_ph', 'soil_moisture_pct', 'air_temp_c', 'air_humidity_pct', 'wind_speed_kmh', 'quality']);

            SensorReading::query()
                ->whereIn('iot_device_id', $deviceIds)
                ->orderBy('recorded_at')
                ->chunk(200, function ($rows) use ($handle): void {
                    foreach ($rows as $row) {
                        fputcsv($handle, [
                            $row->recorded_at?->toIso8601String(),
                            $row->soil_ph,
                            $row->soil_moisture_pct,
                            $row->air_temp_c,
                            $row->air_humidity_pct,
                            $row->wind_speed_kmh,
                            $row->quality,
                        ]);
                    }
                });

            fclose($handle);
        }, "plot-{$plotModel->public_id}-readings.csv", [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
