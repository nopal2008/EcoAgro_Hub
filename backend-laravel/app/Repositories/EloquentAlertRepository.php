<?php

namespace App\Repositories;

use App\Contracts\AlertRepositoryInterface;
use App\Models\Alert;

class EloquentAlertRepository implements AlertRepositoryInterface
{
    public function updateOrCreate(array $attributes, array $values): Alert
    {
        return Alert::query()->updateOrCreate($attributes, $values);
    }

    public function resolveOpenDeviceOfflineForPlot(int $landPlotId): void
    {
        Alert::query()
            ->where('land_plot_id', $landPlotId)
            ->where('alert_type', 'device_offline')
            ->where('is_resolved', false)
            ->update([
                'is_resolved' => true,
                'updated_at' => now(),
            ]);
    }
}
