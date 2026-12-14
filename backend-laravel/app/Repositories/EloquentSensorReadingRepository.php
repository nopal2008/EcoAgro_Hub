<?php

namespace App\Repositories;

use App\Contracts\SensorReadingRepositoryInterface;
use App\Models\IotDevice;
use App\Models\SensorReading;

class EloquentSensorReadingRepository implements SensorReadingRepositoryInterface
{
    public function createForDevice(IotDevice $device, array $data): SensorReading
    {
        return SensorReading::query()->create([
            'iot_device_id' => $device->id,
            ...$data,
            'recorded_at' => now(),
        ]);
    }
}
