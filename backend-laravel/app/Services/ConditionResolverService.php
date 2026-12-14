<?php

namespace App\Services;

use App\Models\DeviceCalibration;
use App\Models\LandPlot;
use App\Models\ManualMeasurement;
use App\Models\SensorReading;
use App\Models\WeatherApiSnapshot;
use Carbon\CarbonInterface;

class ConditionResolverService
{
    public const IOT_ONLINE_WINDOW_MINUTES = 15;

    public const IOT_PH_FRESHNESS_HOURS = 24;

    public const MANUAL_PH_FRESHNESS_DAYS = 14;

    public function resolve(LandPlot $plot, ?string $requestedMode = null, ?CarbonInterface $now = null): array
    {
        $now ??= now();
        $mode = $requestedMode ?? $plot->active_mode ?? 'api';

        $devices = $plot->iotDevices()
            ->whereNull('revoked_at')
            ->get();

        $freshDevices = $devices->filter(function ($device) use ($now): bool {
            return $device->status === 'online'
                && $device->last_seen_at !== null
                && $device->last_seen_at->greaterThanOrEqualTo($now->copy()->subMinutes(self::IOT_ONLINE_WINDOW_MINUTES));
        });

        $iotReading = null;
        if ($mode === 'iot' && $freshDevices->isNotEmpty()) {
            $iotReading = SensorReading::query()
                ->whereIn('iot_device_id', $freshDevices->pluck('id'))
                ->where('quality', 'ok')
                ->latest('recorded_at')
                ->first();
        }

        $fallbackActive = false;
        $fallbackReason = null;
        if ($mode === 'iot' && $iotReading === null) {
            $fallbackActive = true;
            $fallbackReason = $devices->isEmpty() ? 'no_device' : 'device_offline';
        }

        $effectiveMode = ($mode === 'iot' && $iotReading !== null) ? 'iot' : 'api';

        $weather = $this->latestApiWeather($plot);

        // Soil pH precedence (PRD §4):
        // 1. IoT reading (quality ok, <= 24h)
        // 2. Manual measurement (<= 14d)
        // 3. Regional estimate (dose_locked = true)
        $soilPh = $this->resolveSoilPh($plot, $devices->pluck('id')->all(), $now);
        $doseLocked = in_array($soilPh['source'], ['estimate', 'none'], true);

        $rawPayload = $weather?->raw_payload ?? [];
        $openMeteoRaw = $rawPayload['response'] ?? [];

        $soilMoistureValue = $iotReading?->soil_moisture_pct;
        $soilMoistureSource = $iotReading !== null ? 'iot' : null;
        $soilMoistureMeasuredAt = $iotReading?->recorded_at?->toIso8601String();
        if ($soilMoistureValue === null) {
            $openMeteoMoisture = data_get($rawPayload, 'soil_moisture_0_to_1cm');
            if (is_numeric($openMeteoMoisture)) {
                $soilMoistureValue = round((float) $openMeteoMoisture * 100, 2);
                $soilMoistureSource = strtolower((string) ($weather?->source ?? 'api'));
                $soilMoistureMeasuredAt = $weather?->fetched_at?->toIso8601String();
            }
        }

        $tempValue = $iotReading?->air_temp_c ?? $weather?->temperature_c;
        $tempSource = $iotReading?->air_temp_c !== null ? 'iot' : ($weather?->temperature_c !== null ? 'api' : 'none');

        $windValue = $iotReading?->wind_speed_kmh ?? $weather?->wind_speed_kmh;
        $windSource = $iotReading?->wind_speed_kmh !== null ? 'iot' : ($weather?->wind_speed_kmh !== null ? 'api' : 'none');

        $humidityValue = $iotReading?->air_humidity_pct ?? data_get($openMeteoRaw, 'current.relative_humidity_2m');
        $humiditySource = $iotReading?->air_humidity_pct !== null ? 'iot' : ($humidityValue !== null ? 'api' : 'none');

        return [
            'requested_mode' => $mode,
            'effective_mode' => $effectiveMode,
            'fallback_active' => $fallbackActive,
            'fallback_reason' => $fallbackReason,
            'dose_locked' => $doseLocked,
            'weather_source' => $weather?->source,
            'weather_fetched_at' => $weather?->fetched_at?->toIso8601String(),
            'metrics' => [
                'soil_ph' => $soilPh,
                'soil_moisture_pct' => [
                    'value' => $soilMoistureValue !== null ? (float) $soilMoistureValue : null,
                    'source' => $soilMoistureSource ?? 'none',
                    'confidence' => $soilMoistureSource === 'iot' ? 0.90 : ($soilMoistureSource ? 0.60 : 0.0),
                    'measured_at' => $soilMoistureMeasuredAt,
                ],
                'temperature_c' => [
                    'value' => $tempValue !== null ? (float) $tempValue : null,
                    'source' => $tempSource,
                    'confidence' => $tempSource === 'iot' ? 0.92 : ($tempSource === 'api' ? 0.75 : 0.0),
                    'measured_at' => $tempSource === 'iot'
                        ? $iotReading?->recorded_at?->toIso8601String()
                        : $weather?->fetched_at?->toIso8601String(),
                ],
                'air_humidity_pct' => [
                    'value' => $humidityValue !== null ? (float) $humidityValue : null,
                    'source' => $humiditySource,
                    'confidence' => $humiditySource === 'iot' ? 0.90 : ($humiditySource === 'api' ? 0.70 : 0.0),
                    'measured_at' => $humiditySource === 'iot'
                        ? $iotReading?->recorded_at?->toIso8601String()
                        : $weather?->fetched_at?->toIso8601String(),
                ],
                'wind_speed_kmh' => [
                    'value' => $windValue !== null ? (float) $windValue : null,
                    'source' => $windSource,
                    'confidence' => $windSource === 'iot' ? 0.90 : ($windSource === 'api' ? 0.75 : 0.0),
                    'measured_at' => $windSource === 'iot'
                        ? $iotReading?->recorded_at?->toIso8601String()
                        : $weather?->fetched_at?->toIso8601String(),
                ],
                'wind_bearing_deg' => [
                    'value' => ($iotReading?->wind_bearing_deg ?? $weather?->wind_bearing_deg) !== null
                        ? (float) ($iotReading?->wind_bearing_deg ?? $weather?->wind_bearing_deg)
                        : null,
                    'source' => $iotReading?->wind_bearing_deg !== null ? 'iot' : ($weather?->wind_bearing_deg !== null ? 'api' : 'none'),
                    'confidence' => $iotReading?->wind_bearing_deg !== null ? 0.90 : 0.70,
                    'measured_at' => $iotReading?->recorded_at?->toIso8601String() ?? $weather?->fetched_at?->toIso8601String(),
                ],
                'rain_probability_pct' => [
                    'value' => $weather?->rain_probability_pct !== null ? (float) $weather->rain_probability_pct : null,
                    'source' => $weather?->rain_probability_pct !== null ? 'api' : 'none',
                    'confidence' => $weather?->rain_probability_pct !== null ? 0.75 : 0.0,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
                'rainfall_mm' => [
                    'value' => $weather?->rainfall_mm !== null ? (float) $weather->rainfall_mm : null,
                    'source' => $weather?->rainfall_mm !== null ? 'api' : 'none',
                    'confidence' => $weather?->rainfall_mm !== null ? 0.75 : 0.0,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
                'solar_radiation' => [
                    'value' => $weather?->solar_radiation !== null ? (float) $weather->solar_radiation : null,
                    'source' => $weather?->solar_radiation !== null ? 'api' : 'none',
                    'confidence' => $weather?->solar_radiation !== null ? 0.75 : 0.0,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
                'ndvi_index' => [
                    'value' => $weather?->ndvi_index !== null ? (float) $weather->ndvi_index : null,
                    'source' => $weather?->ndvi_index !== null ? 'api' : 'none',
                    'confidence' => $weather?->ndvi_index !== null ? 0.80 : 0.0,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
                'et0_fao_evapotranspiration' => [
                    'value' => is_numeric(data_get($rawPayload, 'et0_fao_evapotranspiration'))
                        ? (float) data_get($rawPayload, 'et0_fao_evapotranspiration')
                        : null,
                    'source' => data_get($rawPayload, 'et0_fao_evapotranspiration') !== null ? 'api' : 'none',
                    'confidence' => 0.70,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
                'season_phase' => [
                    'value' => $weather?->season_phase,
                    'source' => $weather?->season_phase ? 'api' : 'none',
                    'confidence' => 0.80,
                    'measured_at' => $weather?->fetched_at?->toIso8601String(),
                ],
            ],
        ];
    }

    private function resolveSoilPh(LandPlot $plot, array $deviceIds, CarbonInterface $now): array
    {
        if (! empty($deviceIds)) {
            $iotPh = SensorReading::query()
                ->whereIn('iot_device_id', $deviceIds)
                ->where('quality', 'ok')
                ->whereNotNull('soil_ph')
                ->where('recorded_at', '>=', $now->copy()->subHours(self::IOT_PH_FRESHNESS_HOURS))
                ->latest('recorded_at')
                ->first();

            if ($iotPh) {
                $latestCalibration = DeviceCalibration::query()
                    ->where('iot_device_id', $iotPh->iot_device_id)
                    ->where('sensor', 'soil_ph')
                    ->latest('calibrated_at')
                    ->first();

                $calibrationStale = $latestCalibration !== null
                    && $latestCalibration->calibrated_at->lessThan($now->copy()->subDays(90));

                return [
                    'value' => (float) $iotPh->soil_ph,
                    'source' => 'iot',
                    'confidence' => $calibrationStale ? 0.70 : 0.90,
                    'measured_at' => $iotPh->recorded_at?->toIso8601String(),
                ];
            }
        }

        $manual = ManualMeasurement::query()
            ->where('land_plot_id', $plot->id)
            ->where('measured_at', '>=', $now->copy()->subDays(self::MANUAL_PH_FRESHNESS_DAYS))
            ->latest('measured_at')
            ->first();

        if ($manual) {
            $confidence = match ($manual->method) {
                'lab' => 0.95,
                'handheld_meter' => 0.85,
                default => 0.80,
            };

            return [
                'value' => (float) $manual->soil_ph,
                'source' => 'manual',
                'confidence' => $confidence,
                'measured_at' => $manual->measured_at?->toIso8601String(),
                'method' => $manual->method,
            ];
        }

        if ($plot->soil_ph_estimate !== null) {
            return [
                'value' => (float) $plot->soil_ph_estimate,
                'source' => 'estimate',
                'confidence' => 0.40,
                'measured_at' => $plot->updated_at?->toIso8601String(),
            ];
        }

        return [
            'value' => null,
            'source' => 'none',
            'confidence' => 0.0,
            'measured_at' => null,
        ];
    }

    private function latestApiWeather(LandPlot $plot): ?WeatherApiSnapshot
    {
        $snapshots = $plot->weatherSnapshots()
            ->whereIn('source', ['BMKG', 'OPEN_METEO', 'NASA_POWER'])
            ->latest('fetched_at')
            ->get()
            ->unique('source')
            ->keyBy('source');

        return $snapshots->get('OPEN_METEO')
            ?? $snapshots->get('BMKG')
            ?? $snapshots->get('NASA_POWER');
    }
}
