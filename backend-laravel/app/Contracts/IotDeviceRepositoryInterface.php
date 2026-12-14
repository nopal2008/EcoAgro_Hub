<?php

namespace App\Contracts;

use App\Models\IotDevice;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Collection;

interface IotDeviceRepositoryInterface
{
    public function findByToken(string $token): ?IotDevice;

    public function staleOnlineDevices(DateTimeInterface $cutoff): Collection;

    public function markOffline(IotDevice $device, DateTimeInterface $cutoff): bool;

    public function markOnline(IotDevice $device): void;

    public function hasOfflineDevicesForPlot(int $landPlotId): bool;
}
