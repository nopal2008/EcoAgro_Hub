<?php

namespace App\Contracts;

use App\Models\Alert;

interface AlertRepositoryInterface
{
    public function updateOrCreate(array $attributes, array $values): Alert;

    public function resolveOpenDeviceOfflineForPlot(int $landPlotId): void;
}
