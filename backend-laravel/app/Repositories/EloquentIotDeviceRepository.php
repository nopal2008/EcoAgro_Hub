<?php

namespace App\Repositories;

use App\Contracts\IotDeviceRepositoryInterface;
use App\Models\IotDevice;
use DateTimeInterface;
use Illuminate\Database\Eloquent\Collection;

class EloquentIotDeviceRepository implements IotDeviceRepositoryInterface
{
    public function findByToken(string $token): ?IotDevice
    {
        if ($token === '') {
            return null;
        }

        $hash = hash('sha256', $token);

        return IotDevice::query()
            ->with('landPlot')
            ->whereNull('revoked_at')
            ->where(function ($query) use ($hash, $token): void {
                $query->where('token_hash', $hash)
                    ->orWhere('api_token', $token);
            })
            ->first();
    }

    public function staleOnlineDevices(DateTimeInterface $cutoff): Collection
    {
        return IotDevice::query()
            ->with('landPlot')
            ->whereNull('revoked_at')
            ->where('status', 'online')
            ->whereHas('landPlot', fn ($query) => $query->where('active_mode', 'iot'))
            ->where(function ($query) use ($cutoff): void {
                $query->whereNull('last_seen_at')
                    ->orWhere('last_seen_at', '<', $cutoff);
            })
            ->orderBy('id')
            ->get();
    }

    public function markOffline(IotDevice $device, DateTimeInterface $cutoff): bool
    {
        $updated = IotDevice::query()
            ->whereKey($device->id)
            ->where('status', 'online')
            ->whereHas('landPlot', fn ($query) => $query->where('active_mode', 'iot'))
            ->where(function ($query) use ($cutoff): void {
                $query->whereNull('last_seen_at')
                    ->orWhere('last_seen_at', '<', $cutoff);
            })
            ->update([
                'status' => 'offline',
                'updated_at' => now(),
            ]);

        return $updated > 0;
    }

    public function markOnline(IotDevice $device): void
    {
        $device->update([
            'status' => 'online',
            'last_seen_at' => now(),
        ]);
    }

    public function hasOfflineDevicesForPlot(int $landPlotId): bool
    {
        return IotDevice::query()
            ->where('land_plot_id', $landPlotId)
            ->whereNull('revoked_at')
            ->where('status', 'offline')
            ->exists();
    }
}
