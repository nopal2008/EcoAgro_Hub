<?php

namespace App\Contracts;

use App\Models\LandPlot;

interface SporeDriftServiceInterface
{
    public function analyze(LandPlot $origin, float $windBearingDeg, float $radiusMeters = 500): array;
}
