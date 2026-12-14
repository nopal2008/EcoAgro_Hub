<?php

namespace App\Contracts;

use App\Models\IotDevice;
use App\Models\SensorReading;

interface SensorReadingRepositoryInterface
{
    public function createForDevice(IotDevice $device, array $data): SensorReading;
}
