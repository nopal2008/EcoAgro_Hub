<?php

namespace App\Contracts;

use App\Models\LandPlot;

interface CropRecommendationServiceInterface
{
    public function recalculate(
        LandPlot $plot,
        float $soilPh,
        float $tempC,
        string $season = 'Hujan'
    ): array;
}
