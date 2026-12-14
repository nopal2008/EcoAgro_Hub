<?php

namespace App\Services;

use App\Contracts\AlertRepositoryInterface;
use App\Contracts\IotDeviceRepositoryInterface;
use App\Contracts\IotOfflineDetectionServiceInterface;
use Illuminate\Support\Facades\DB;

class IotOfflineDetectionService implements IotOfflineDetectionServiceInterface
{
    private const OFFLINE_AFTER_MINUTES = 15;

    public function __construct(
        private readonly IotDeviceRepositoryInterface $devices,
        private readonly AlertRepositoryInterface $alerts
    ) {}

    public function markStaleDevicesOffline(): int
    {
        $cutoff = now()->subMinutes(self::OFFLINE_AFTER_MINUTES);
        $markedOffline = 0;

        foreach ($this->devices->staleOnlineDevices($cutoff) as $device) {
            $markedOffline += DB::transaction(function () use ($device, $cutoff): int {
                if (! $this->devices->markOffline($device, $cutoff)) {
                    return 0;
                }

                $plot = $device->landPlot;
                $this->alerts->updateOrCreate(
                    [
                        'land_plot_id' => $plot->id,
                        'alert_type' => 'device_offline',
                        'is_resolved' => false,
                    ],
                    [
                        'source_mode' => 'iot',
                        'severity' => 'high',
                        'title' => "Node IoT Offline - {$plot->plot_name}",
                        'description' => "Perangkat {$device->device_code} tidak mengirim data selama lebih dari ".self::OFFLINE_AFTER_MINUTES.' menit.',
                    ]
                );

                return 1;
            });
        }

        return $markedOffline;
    }
}
