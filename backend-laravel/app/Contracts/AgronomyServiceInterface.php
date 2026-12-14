<?php

namespace App\Contracts;

use App\Models\Crop;

interface AgronomyServiceInterface
{
    public function calculateDolomite(
        float $currentPh,
        float $targetPh,
        float $areaHectares,
        string $soilType = 'lempung'
    ): array;

    public function evaluateSprayWindow(float $windSpeedKmh, float $rainProbabilityPct = 0): array;

    public function scoreCrop(Crop $crop, float $soilPh, float $tempC, string $season): array;
}
