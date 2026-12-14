<?php

namespace App\Services;

use App\Contracts\ActionTaskRepositoryInterface;
use App\Contracts\AlertRepositoryInterface;
use App\Contracts\LandPlotRepositoryInterface;
use App\Contracts\SporeDriftGatewayInterface;
use App\Contracts\SporeDriftServiceInterface;
use App\Exceptions\SporeDriftUnavailableException;
use App\Models\LandPlot;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SporeDriftService implements SporeDriftServiceInterface
{
    public function __construct(
        private readonly LandPlotRepositoryInterface $landPlots,
        private readonly AlertRepositoryInterface $alerts,
        private readonly ActionTaskRepositoryInterface $actionTasks,
        private readonly SporeDriftGatewayInterface $gateway
    ) {}

    public function analyze(LandPlot $origin, float $windBearingDeg, float $radiusMeters = 500): array
    {
        try {
            $candidatePayload = $this->landPlots->nearbyPlots($origin, $radiusMeters)
                ->map(fn (LandPlot $plot): array => [
                    'plot_id' => $plot->id,
                    'plot_name' => $plot->plot_name,
                    'geojson' => $plot->geojson_polygon,
                ])
                ->values()
                ->all();
        } catch (QueryException $exception) {
            Log::error('Could not load neighboring plots for spore-drift analysis.', [
                'land_plot_id' => $origin->id,
                'exception' => $exception,
            ]);

            return ['triggered' => false, 'error' => 'Neighboring plots could not be loaded.'];
        }

        try {
            $gatewayResponse = $this->gateway->analyze([
                'origin_lat' => $origin->center_lat,
                'origin_lng' => $origin->center_lng,
                'wind_bearing_deg' => $windBearingDeg,
                'radius_meters' => $radiusMeters,
                'spread_angle_deg' => 30,
                'candidate_plots' => $candidatePayload,
            ]);
        } catch (SporeDriftUnavailableException $exception) {
            Log::warning('Spore-drift analysis is unavailable.', [
                'land_plot_id' => $origin->id,
                'exception' => $exception,
            ]);

            return ['triggered' => false, 'error' => 'FastAPI GIS service is unavailable.'];
        }

        $gisData = $gatewayResponse['data'];
        $affectedPlots = $gisData['affected_plots'] ?? [];
        if (! is_array($affectedPlots)) {
            Log::warning('FastAPI GIS response has an invalid affected_plots field.', [
                'land_plot_id' => $origin->id,
            ]);

            return ['triggered' => false, 'error' => 'FastAPI GIS service returned an invalid response.'];
        }

        try {
            DB::transaction(function () use ($affectedPlots, $origin, $windBearingDeg, $radiusMeters): void {
                foreach ($affectedPlots as $affected) {
                    if (! is_array($affected) || ! isset($affected['plot_id']) || ! is_numeric($affected['plot_id'])) {
                        throw new SporeDriftUnavailableException('FastAPI GIS response contains an invalid affected plot.');
                    }

                    $plotId = (int) $affected['plot_id'];
                    $this->alerts->updateOrCreate(
                        [
                            'land_plot_id' => $plotId,
                            'alert_type' => 'spore_drift',
                            'is_resolved' => false,
                        ],
                        [
                            'source_mode' => 'ai_gis',
                            'severity' => 'high',
                            'title' => 'Peringatan Sebaran Spora Searah Angin',
                            'description' => "Terdeteksi kelembaban tinggi/risiko jamur di {$origin->plot_name} dengan arah angin {$windBearingDeg}° menuju lahan Anda (radius {$radiusMeters}m).",
                        ]
                    );

                    $this->actionTasks->updateOrCreate(
                        [
                            'land_plot_id' => $plotId,
                            'category' => 'pest_control',
                            'status' => 'pending',
                        ],
                        [
                            'title' => 'Pencegahan Spora Jamur dari Lahan Hulu',
                            'condition_detected' => "Angin bertiup {$windBearingDeg}° dari {$origin->plot_name} yang lembap tinggi",
                            'crop_impact' => 'Risiko penularan spora jamur (hawar/blas) ke daun tanaman dalam 24–48 jam',
                            'exact_action' => 'Periksa bagian bawah daun dan siapkan penyemprotan fungisida preventif saat jendela angin aman.',
                            'priority' => 'high',
                            'due_at' => now()->addHours(12),
                        ]
                    );

                    $this->landPlots->updateRiskStatus($plotId, 'warning');
                }
            });
        } catch (QueryException|SporeDriftUnavailableException $exception) {
            Log::error('Could not persist spore-drift analysis results.', [
                'land_plot_id' => $origin->id,
                'exception' => $exception,
            ]);

            return ['triggered' => false, 'error' => 'Spore-drift alerts could not be saved.'];
        }

        return [
            'triggered' => true,
            'affected_count' => $gisData['affected_count'] ?? count($affectedPlots),
            'affected_plots' => $affectedPlots,
            'cone_geojson' => $gisData['cone_geojson'] ?? null,
        ];
    }
}
