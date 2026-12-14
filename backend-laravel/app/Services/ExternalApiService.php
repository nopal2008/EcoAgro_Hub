<?php

namespace App\Services;

use App\Models\LandPlot;
use App\Models\WeatherApiSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use UnexpectedValueException;

class ExternalApiService
{
    private const TIMEOUT_SECONDS = 8;

    public function syncWeather(LandPlot $plot): array
    {
        $results = [];

        foreach ([
            'BMKG' => fn (): array => $this->fetchBmkg($plot),
            'OPEN_METEO' => fn (): array => $this->fetchOpenMeteo($plot),
            'NASA_POWER' => fn (): array => $this->fetchNasaPower($plot),
        ] as $source => $fetch) {
            try {
                $snapshot = $fetch();
                WeatherApiSnapshot::query()->create([
                    'land_plot_id' => $plot->id,
                    'source' => $source,
                    ...$snapshot,
                    'fetched_at' => now(),
                ]);
                $results[$source] = ['synced' => true];
            } catch (ConnectionException|RequestException|UnexpectedValueException $exception) {
                Log::warning('External weather source could not be synchronized.', [
                    'source' => $source,
                    'land_plot_id' => $plot->id,
                    'exception' => $exception,
                ]);
                $results[$source] = ['synced' => false, 'error' => $exception->getMessage()];
            }
        }

        return [
            'land_plot_id' => $plot->id,
            'sources' => $results,
            'synced_count' => count(array_filter($results, fn (array $result): bool => $result['synced'])),
        ];
    }

    public function syncApiModePlots(): array
    {
        $summary = ['plots' => 0, 'successful_sources' => 0];

        LandPlot::query()
            ->where('active_mode', 'api')
            ->orderBy('id')
            ->chunkById(100, function ($plots) use (&$summary): void {
                foreach ($plots as $plot) {
                    $result = $this->syncWeather($plot);
                    $summary['plots']++;
                    $summary['successful_sources'] += $result['synced_count'];
                }
            });

        return $summary;
    }

    public function estimateSoil(float $latitude, float $longitude): array
    {
        try {
            $response = Http::timeout(self::TIMEOUT_SECONDS)
                ->get('https://rest.isric.org/soilgrids/v2.0/properties/query', [
                    'lon' => $longitude,
                    'lat' => $latitude,
                    'property' => ['phh2o', 'clay', 'sand'],
                    'depth' => '0-5cm',
                    'value' => 'mean',
                ])
                ->throw();
        } catch (ConnectionException|RequestException|UnexpectedValueException $exception) {
            Log::warning('SoilGrids estimate is unavailable.', [
                'latitude' => $latitude,
                'longitude' => $longitude,
                'exception' => $exception,
            ]);

            return ['available' => false, 'error' => 'SoilGrids is unavailable.'];
        }

        $payload = $response->json();
        if (! is_array($payload)) {
            throw new UnexpectedValueException('SoilGrids returned an invalid response.');
        }

        $layers = $payload['properties']['layers'] ?? [];
        $phMean = $this->soilLayerMean($layers, 'phh2o');
        $clayMean = $this->soilLayerMean($layers, 'clay');
        $sandMean = $this->soilLayerMean($layers, 'sand');

        if ($phMean === null && $clayMean === null && $sandMean === null) {
            return ['available' => false, 'error' => 'SoilGrids did not return soil values for this location.'];
        }

        return [
            'available' => true,
            'soil_ph' => $phMean !== null ? round($phMean / 10, 2) : null,
            'soil_type' => $this->inferSoilType($clayMean, $sandMean),
            'clay_g_per_kg' => $clayMean,
            'sand_g_per_kg' => $sandMean,
        ];
    }

    private function fetchBmkg(LandPlot $plot): array
    {
        if (! $plot->region_code) {
            throw new UnexpectedValueException('The land plot does not have a BMKG region code.');
        }

        $payload = Http::timeout(self::TIMEOUT_SECONDS)
            ->get('https://api.bmkg.go.id/publik/prakiraan-cuaca', ['adm4' => $plot->region_code])
            ->throw()
            ->json();

        if (! is_array($payload)) {
            throw new UnexpectedValueException('BMKG returned an invalid response.');
        }

        $forecast = $this->findForecastRecord($payload);
        if ($forecast === null) {
            throw new UnexpectedValueException('BMKG response did not contain forecast data.');
        }

        return [
            'temperature_c' => $this->numericOrNull($forecast['t'] ?? null),
            'rainfall_mm' => $this->numericOrNull($forecast['tp'] ?? null),
            'rain_probability_pct' => null,
            'wind_speed_kmh' => $this->numericOrNull($forecast['ws'] ?? null),
            'wind_bearing_deg' => $this->numericOrNull($forecast['wd_deg'] ?? null),
            'wind_direction' => isset($forecast['wd']) ? (string) $forecast['wd'] : null,
            'raw_payload' => $payload,
        ];
    }

    private function fetchOpenMeteo(LandPlot $plot): array
    {
        $payload = Http::timeout(self::TIMEOUT_SECONDS)
            ->get('https://api.open-meteo.com/v1/forecast', [
                'latitude' => $plot->center_lat,
                'longitude' => $plot->center_lng,
                'current' => 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m',
                'hourly' => 'precipitation_probability,rain,soil_moisture_0_to_1cm,et0_fao_evapotranspiration',
                'timezone' => 'Asia/Jakarta',
                'forecast_days' => 2,
            ])
            ->throw()
            ->json();

        if (! is_array($payload)) {
            throw new UnexpectedValueException('Open-Meteo returned an invalid response.');
        }

        $current = $payload['current'] ?? [];
        $hourly = $payload['hourly'] ?? [];

        return [
            'temperature_c' => $this->numericOrNull($current['temperature_2m'] ?? null),
            'rainfall_mm' => $this->numericOrNull($hourly['rain'][0] ?? null),
            'rain_probability_pct' => $this->numericOrNull($hourly['precipitation_probability'][0] ?? null),
            'wind_speed_kmh' => $this->numericOrNull($current['wind_speed_10m'] ?? null),
            'wind_bearing_deg' => $this->numericOrNull($current['wind_direction_10m'] ?? null),
            'raw_payload' => [
                'response' => $payload,
                'soil_moisture_0_to_1cm' => $hourly['soil_moisture_0_to_1cm'][0] ?? null,
                'et0_fao_evapotranspiration' => $hourly['et0_fao_evapotranspiration'][0] ?? null,
            ],
        ];
    }

    private function fetchNasaPower(LandPlot $plot): array
    {
        $end = CarbonImmutable::now();
        $start = $end->subDays(7);
        $payload = Http::timeout(self::TIMEOUT_SECONDS)
            ->get('https://power.larc.nasa.gov/api/temporal/daily/point', [
                'parameters' => 'T2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN,RH2M',
                'community' => 'AG',
                'longitude' => $plot->center_lng,
                'latitude' => $plot->center_lat,
                'start' => $start->format('Ymd'),
                'end' => $end->format('Ymd'),
                'format' => 'JSON',
            ])
            ->throw()
            ->json();

        if (! is_array($payload)) {
            throw new UnexpectedValueException('NASA POWER returned an invalid response.');
        }

        $parameters = $payload['properties']['parameter'] ?? [];
        $temperatures = $this->validParameterValues($parameters['T2M'] ?? []);
        $rainfall = $this->validParameterValues($parameters['PRECTOTCORR'] ?? []);
        $solar = $this->latestParameterValue($parameters['ALLSKY_SFC_SW_DWN'] ?? []);
        $averageRainfall = $rainfall === [] ? null : array_sum($rainfall) / count($rainfall);

        return [
            'temperature_c' => $temperatures === [] ? null : array_sum($temperatures) / count($temperatures),
            'rainfall_mm' => $averageRainfall,
            'solar_radiation' => $solar,
            'season_phase' => $this->seasonFromAverageRainfall($averageRainfall),
            'raw_payload' => $payload,
        ];
    }

    private function findForecastRecord(array $node): ?array
    {
        if (array_key_exists('t', $node) && (array_key_exists('ws', $node) || array_key_exists('weather_desc', $node))) {
            return $node;
        }

        foreach ($node as $value) {
            if (is_array($value) && ($record = $this->findForecastRecord($value)) !== null) {
                return $record;
            }
        }

        return null;
    }

    private function soilLayerMean(array $layers, string $name): ?float
    {
        foreach ($layers as $layer) {
            if (($layer['name'] ?? null) !== $name) {
                continue;
            }

            $mean = $layer['depths'][0]['values']['mean'] ?? null;

            return $this->numericOrNull($mean);
        }

        return null;
    }

    private function inferSoilType(?float $clay, ?float $sand): ?string
    {
        if ($clay === null && $sand === null) {
            return null;
        }

        if ($clay !== null && $clay >= 400) {
            return 'liat';
        }
        if ($sand !== null && $sand >= 700) {
            return 'berpasir';
        }

        return 'lempung';
    }

    private function numericOrNull(mixed $value): ?float
    {
        return is_numeric($value) ? (float) $value : null;
    }

    private function validParameterValues(array $values): array
    {
        return array_values(array_filter(
            array_map(fn (mixed $value): ?float => $this->numericOrNull($value), $values),
            fn (?float $value): bool => $value !== null && $value !== -999.0
        ));
    }

    private function latestParameterValue(array $values): ?float
    {
        $validValues = $this->validParameterValues($values);

        return $validValues === [] ? null : end($validValues);
    }

    private function seasonFromAverageRainfall(?float $averageRainfall): ?string
    {
        if ($averageRainfall === null) {
            return null;
        }

        return match (true) {
            $averageRainfall >= 5 => 'Hujan',
            $averageRainfall >= 2 => 'Pancaroba',
            default => 'Kemarau',
        };
    }
}
