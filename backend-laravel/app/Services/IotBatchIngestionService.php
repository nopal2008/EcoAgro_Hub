<?php

namespace App\Services;

use App\Contracts\AlertRepositoryInterface;
use App\Contracts\IotDeviceRepositoryInterface;
use App\Models\IotDevice;
use App\Models\SensorReading;
use Carbon\Carbon;

class IotBatchIngestionService
{
    public function __construct(
        private readonly IotDeviceRepositoryInterface $devices,
        private readonly AlertRepositoryInterface $alerts,
        private readonly AlertEvaluatorService $alertEvaluator,
    ) {}

    /**
     * PRD M5 (BE-IOT-03, BE-IOT-04):
     * Accepts 1..100 readings, idempotent on (iot_device_id, recorded_at),
     * rejects recorded_at > now+5m or < now-7d, runs quality pipeline.
     *
     * @return array{accepted: int, duplicates: int, rejected: array<int, array<string, mixed>>}
     */
    public function ingestBatch(IotDevice $device, array $readings): array
    {
        $now = now();
        $minTime = $now->copy()->subDays(7);
        $maxTime = $now->copy()->addMinutes(5);

        $accepted = 0;
        $duplicates = 0;
        $rejected = [];

        $previousReading = SensorReading::query()
            ->where('iot_device_id', $device->id)
            ->where('quality', '!=', 'invalid')
            ->orderByDesc('recorded_at')
            ->first();

        foreach ($readings as $idx => $item) {
            if (! is_array($item)) {
                $rejected[] = ['index' => $idx, 'reason' => 'invalid_item'];

                continue;
            }

            try {
                $recordedAt = isset($item['recorded_at'])
                    ? Carbon::parse($item['recorded_at'])->utc()
                    : $now->copy()->utc();
            } catch (\Throwable) {
                $rejected[] = ['index' => $idx, 'reason' => 'invalid_recorded_at'];

                continue;
            }

            if ($recordedAt->greaterThan($maxTime) || $recordedAt->lessThan($minTime)) {
                $rejected[] = ['index' => $idx, 'reason' => 'timestamp_out_of_window'];

                continue;
            }

            $exists = SensorReading::query()
                ->where('iot_device_id', $device->id)
                ->where('recorded_at', $recordedAt)
                ->exists();

            if ($exists) {
                $duplicates++;

                continue;
            }

            $quality = $this->classifyQuality($device, $item, $recordedAt, $previousReading);

            if ($quality === 'invalid') {
                $rejected[] = ['index' => $idx, 'reason' => 'value_out_of_range'];

                continue;
            }

            $created = SensorReading::query()->create([
                'iot_device_id' => $device->id,
                'soil_ph' => $item['soil_ph'] ?? null,
                'air_rain_ph' => $item['rain_ph'] ?? $item['air_rain_ph'] ?? null,
                'soil_moisture_pct' => $item['soil_moisture_pct'] ?? null,
                'air_temp_c' => $item['air_temp_c'] ?? null,
                'air_humidity_pct' => $item['air_humidity_pct'] ?? null,
                'wind_speed_kmh' => $item['wind_speed_kmh'] ?? null,
                'wind_bearing_deg' => $item['wind_dir_deg'] ?? $item['wind_bearing_deg'] ?? null,
                'wind_direction' => $item['wind_direction'] ?? null,
                'quality' => $quality,
                'recorded_at' => $recordedAt,
                'ingested_at' => now(),
            ]);

            $previousReading = $created;
            $accepted++;
        }

        if ($accepted > 0 || $duplicates > 0) {
            $this->devices->markOnline($device);
            $plot = $device->landPlot;
            if ($plot) {
                if (! $this->devices->hasOfflineDevicesForPlot((int) $plot->id)) {
                    $this->alerts->resolveOpenDeviceOfflineForPlot((int) $plot->id);
                }
                $this->alertEvaluator->evaluatePlot($plot);
            }
        }

        return [
            'accepted' => $accepted,
            'duplicates' => $duplicates,
            'rejected' => $rejected,
        ];
    }

    private function classifyQuality(IotDevice $device, array $item, Carbon $recordedAt, ?SensorReading $previous): string
    {
        if (isset($item['soil_ph']) && ((float) $item['soil_ph'] < 0 || (float) $item['soil_ph'] > 14)) {
            return 'invalid';
        }
        if (isset($item['soil_moisture_pct']) && ((float) $item['soil_moisture_pct'] < 0 || (float) $item['soil_moisture_pct'] > 100)) {
            return 'invalid';
        }
        if (isset($item['air_humidity_pct']) && ((float) $item['air_humidity_pct'] < 0 || (float) $item['air_humidity_pct'] > 100)) {
            return 'invalid';
        }
        if (isset($item['wind_speed_kmh']) && ((float) $item['wind_speed_kmh'] < 0 || (float) $item['wind_speed_kmh'] > 300)) {
            return 'invalid';
        }

        // pH jump > 1.0 within 10 minutes -> suspect
        if (isset($item['soil_ph']) && $previous && $previous->soil_ph !== null && $previous->recorded_at) {
            $diffMinutes = abs($recordedAt->diffInMinutes($previous->recorded_at));
            if ($diffMinutes <= 10 && abs((float) $item['soil_ph'] - (float) $previous->soil_ph) > 1.0) {
                return 'suspect';
            }
        }

        // Identical soil_ph for > 6 hours -> suspect
        if (isset($item['soil_ph'])) {
            $sixHoursAgo = $recordedAt->copy()->subHours(6);
            $olderSameCount = SensorReading::query()
                ->where('iot_device_id', $device->id)
                ->where('recorded_at', '<=', $sixHoursAgo)
                ->where('soil_ph', (float) $item['soil_ph'])
                ->exists();

            if ($olderSameCount) {
                $anyDifferentSince = SensorReading::query()
                    ->where('iot_device_id', $device->id)
                    ->where('recorded_at', '>', $sixHoursAgo)
                    ->where('soil_ph', '!=', (float) $item['soil_ph'])
                    ->exists();

                if (! $anyDifferentSince) {
                    return 'suspect';
                }
            }
        }

        return 'ok';
    }
}
