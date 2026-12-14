<?php

namespace Tests\Feature;

use App\Models\LandPlot;
use App\Models\User;
use App\Models\WeatherApiSnapshot;
use App\Services\ExternalApiService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ExternalApiServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_normalizes_and_saves_weather_from_bmkg_open_meteo_and_nasa_power(): void
    {
        Http::fake([
            'api.bmkg.go.id/*' => Http::response([
                'data' => [[
                    'cuaca' => [[[
                        't' => 28,
                        'hu' => 81,
                        'ws' => 12,
                        'wd_deg' => 45,
                        'wd' => 'NE',
                        'weather_desc' => 'Cerah Berawan',
                    ]]],
                ]],
            ]),
            'api.open-meteo.com/*' => Http::response([
                'current' => [
                    'temperature_2m' => 27.5,
                    'relative_humidity_2m' => 74,
                    'wind_speed_10m' => 8,
                    'wind_direction_10m' => 50,
                ],
                'hourly' => [
                    'precipitation_probability' => [60],
                    'rain' => [1.2],
                    'soil_moisture_0_to_1cm' => [0.24],
                    'et0_fao_evapotranspiration' => [3.1],
                ],
            ]),
            'power.larc.nasa.gov/*' => Http::response([
                'properties' => [
                    'parameter' => [
                        'T2M' => ['20261201' => 27, '20261202' => 28],
                        'PRECTOTCORR' => ['20261201' => 3, '20261202' => 5, '20261203' => -999],
                        'ALLSKY_SFC_SW_DWN' => ['20261201' => 18, '20261202' => 20],
                    ],
                ],
            ]),
        ]);
        $plot = $this->createPlot('35.08.10.2001');

        $result = app(ExternalApiService::class)->syncWeather($plot);

        $this->assertSame(3, $result['synced_count']);
        $this->assertSame(3, WeatherApiSnapshot::query()->where('land_plot_id', $plot->id)->count());
        $this->assertDatabaseHas('weather_api_snapshots', [
            'land_plot_id' => $plot->id,
            'source' => 'OPEN_METEO',
            'rain_probability_pct' => 60,
        ]);

        $nasa = WeatherApiSnapshot::query()
            ->where('land_plot_id', $plot->id)
            ->where('source', 'NASA_POWER')
            ->firstOrFail();
        $this->assertSame(4.0, $nasa->rainfall_mm);
        $this->assertSame('Pancaroba', $nasa->season_phase);
        $this->assertSame(20.0, $nasa->solar_radiation);
    }

    public function test_it_estimates_soil_ph_and_texture_from_soilgrids(): void
    {
        Http::fake([
            'rest.isric.org/*' => Http::response([
                'properties' => [
                    'layers' => [
                        ['name' => 'phh2o', 'depths' => [['values' => ['mean' => 63]]]],
                        ['name' => 'clay', 'depths' => [['values' => ['mean' => 450]]]],
                        ['name' => 'sand', 'depths' => [['values' => ['mean' => 300]]]],
                    ],
                ],
            ]),
        ]);

        $result = app(ExternalApiService::class)->estimateSoil(-8.13, 113.22);

        $this->assertTrue($result['available']);
        $this->assertSame(6.3, $result['soil_ph']);
        $this->assertSame('liat', $result['soil_type']);
    }

    public function test_it_reports_failed_sources_without_stopping_other_syncs(): void
    {
        Http::fake([
            'api.bmkg.go.id/*' => Http::response(['message' => 'unavailable'], 503),
            'api.open-meteo.com/*' => Http::response(['message' => 'unavailable'], 503),
            'power.larc.nasa.gov/*' => Http::response(['message' => 'unavailable'], 503),
        ]);

        $result = app(ExternalApiService::class)->syncWeather($this->createPlot(null));

        $this->assertSame(0, $result['synced_count']);
        $this->assertFalse($result['sources']['BMKG']['synced']);
        $this->assertFalse($result['sources']['OPEN_METEO']['synced']);
        $this->assertFalse($result['sources']['NASA_POWER']['synced']);
        $this->assertDatabaseCount('weather_api_snapshots', 0);
    }

    private function createPlot(?string $regionCode): LandPlot
    {
        $user = User::factory()->create();

        return LandPlot::query()->create([
            'user_id' => $user->id,
            'plot_name' => 'Weather Test Plot',
            'region_code' => $regionCode,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
        ]);
    }
}
