<?php

namespace App\Contracts;

use App\Models\IotDevice;

interface IotIngestionServiceInterface
{
    public function authenticateDevice(string $token): IotDevice;

    public function ingest(IotDevice $device, array $data): array;
}
