<?php

namespace App\Repositories;

use App\Contracts\LandPlotRepositoryInterface;
use App\Models\LandPlot;
use App\Models\WeatherApiSnapshot;
use Illuminate\Database\Eloquent\Collection;

class EloquentLandPlotRepository implements LandPlotRepositoryInterface
{
    public function latestWeather(LandPlot $landPlot): ?WeatherApiSnapshot
    {
        return $landPlot->weatherSnapshots()->latest('fetched_at')->first();
    }

    public function nearbyPlots(LandPlot $origin, float $radiusMeters): Collection
    {
        $searchRadius = $radiusMeters + 500;

        return LandPlot::query()
            ->where('id', '!=', $origin->id)
            ->whereRaw(
                '(6371000 * ACOS(LEAST(1.0, COS(RADIANS(?)) * COS(RADIANS(center_lat)) * COS(RADIANS(center_lng) - RADIANS(?)) + SIN(RADIANS(?)) * SIN(RADIANS(center_lat))))) <= ?',
                [
                    $origin->center_lat,
                    $origin->center_lng,
                    $origin->center_lat,
                    $searchRadius,
                ]
            )
            ->get();
    }

    public function updateRiskStatus(int $landPlotId, string $status): void
    {
        LandPlot::query()->whereKey($landPlotId)->update([
            'risk_status' => $status,
            'updated_at' => now(),
        ]);
    }
}
