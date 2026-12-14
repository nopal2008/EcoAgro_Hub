<?php

namespace App\Contracts;

use App\Models\LandPlot;
use App\Models\WeatherApiSnapshot;
use Illuminate\Database\Eloquent\Collection;

interface LandPlotRepositoryInterface
{
    public function latestWeather(LandPlot $landPlot): ?WeatherApiSnapshot;

    public function nearbyPlots(LandPlot $origin, float $radiusMeters): Collection;

    public function updateRiskStatus(int $landPlotId, string $status): void;
}
