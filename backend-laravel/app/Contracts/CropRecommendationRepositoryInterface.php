<?php

namespace App\Contracts;

interface CropRecommendationRepositoryInterface
{
    public function replaceForLandPlot(int $landPlotId, array $recommendations): void;
}
