<?php

namespace App\Services;

use App\Contracts\AgronomyServiceInterface;
use App\Models\LandPlot;

class PlotDashboardService
{
    public function __construct(
        private readonly AgronomyServiceInterface $agronomy,
        private readonly ?ConditionResolverService $resolver = null,
    ) {}

    public function build(LandPlot $plot, string $mode): array
    {
        $resolved = ($this->resolver ?? new ConditionResolverService)->resolve($plot, $mode);
        $metrics = $resolved['metrics'];
        $soilPh = $metrics['soil_ph']['value'];
        $windSpeed = $metrics['wind_speed_kmh']['value'];
        $rainProbability = $metrics['rain_probability_pct']['value'];

        $dolomite = (! $resolved['dose_locked'] && $soilPh !== null)
            ? $this->agronomy->calculateDolomite(
                (float) $soilPh,
                (float) ($plot->target_ph ?? 6.4),
                (float) $plot->area_hectares,
                (string) $plot->soil_type
            )
            : null;

        return [
            'plot' => [
                'id' => $plot->id,
                'public_id' => $plot->public_id,
                'plot_name' => $plot->plot_name,
                'active_mode' => $plot->active_mode,
                'risk_status' => $plot->risk_status,
            ],
            'mode' => $mode,
            'effective_mode' => $resolved['effective_mode'],
            'fallback_active' => $resolved['fallback_active'],
            'fallback_reason' => $resolved['fallback_reason'],
            'dose_locked' => $resolved['dose_locked'],
            'data_source' => $resolved['effective_mode'] === 'iot' ? 'iot' : $resolved['weather_source'],
            'provenance' => $metrics,
            'metrics' => [
                'soil_ph' => $soilPh,
                'soil_ph_source' => $metrics['soil_ph']['source'],
                'soil_moisture_pct' => $metrics['soil_moisture_pct']['value'],
                'temperature_c' => $metrics['temperature_c']['value'],
                'air_humidity_pct' => $metrics['air_humidity_pct']['value'],
                'wind_speed_kmh' => $windSpeed,
                'wind_bearing_deg' => $metrics['wind_bearing_deg']['value'],
                'rain_probability_pct' => $rainProbability,
                'rainfall_mm' => $metrics['rainfall_mm']['value'],
                'solar_radiation' => $metrics['solar_radiation']['value'],
                'ndvi_index' => $metrics['ndvi_index']['value'],
                'et0_fao_evapotranspiration' => $metrics['et0_fao_evapotranspiration']['value'],
                'season_phase' => $metrics['season_phase']['value'],
                'recorded_at' => $metrics['temperature_c']['measured_at'] ?? $resolved['weather_fetched_at'],
            ],
            'agronomy' => [
                'dolomite' => $dolomite,
                'spray_window' => $windSpeed === null
                    ? null
                    : $this->agronomy->evaluateSprayWindow((float) $windSpeed, (float) ($rainProbability ?? 0)),
            ],
            'alerts' => $plot->alerts()
                ->where('is_resolved', false)
                ->latest()
                ->limit(20)
                ->get(),
            'pending_tasks' => $plot->actionTasks()
                ->whereIn('status', ['pending', 'in_progress'])
                ->orderBy('due_at')
                ->limit(20)
                ->get(),
            'crop_recommendations' => $plot->cropRecommendations()
                ->with('crop')
                ->orderByDesc('match_score_pct')
                ->limit(3)
                ->get(),
        ];
    }
}
