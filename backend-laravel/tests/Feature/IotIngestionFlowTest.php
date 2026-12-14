<?php

namespace Tests\Feature;

use App\Models\Crop;
use App\Models\IotDevice;
use App\Models\LandPlot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IotIngestionFlowTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_persists_sensor_data_and_recalculates_crop_recommendations(): void
    {
        $user = User::factory()->create();
        $plot = LandPlot::query()->create([
            'user_id' => $user->id,
            'plot_name' => 'Plot Integration',
            'area_hectares' => 1.5,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
            'soil_type' => 'lempung',
        ]);
        IotDevice::query()->create([
            'land_plot_id' => $plot->id,
            'device_code' => 'NODE-INTEGRATION',
            'api_token' => 'integration-secret',
        ]);
        Crop::query()->create([
            'name' => 'Jagung',
            'min_ph' => 5.5,
            'max_ph' => 7.0,
            'optimal_temp_min' => 20,
            'optimal_temp_max' => 32,
            'preferred_season' => 'Semua',
            'growth_duration_days' => 90,
        ]);

        $response = $this->withHeader('X-Device-Token', 'integration-secret')
            ->postJson('/api/iot/readings', [
                'soil_ph' => 6.2,
                'soil_moisture_pct' => 58,
                'air_temp_c' => 28,
                'air_humidity_pct' => 65,
                'wind_speed_kmh' => 5,
            ]);

        $response->assertCreated()
            ->assertJsonPath('status', 'ingested')
            ->assertJsonPath('device', 'NODE-INTEGRATION')
            ->assertJsonPath('risk_status', 'optimal')
            ->assertJsonPath('agronomy.top_crops.0.crop', 'Jagung');

        $this->assertDatabaseHas('sensor_readings', [
            'iot_device_id' => IotDevice::query()->firstOrFail()->id,
            'soil_ph' => 6.2,
        ]);
        $this->assertDatabaseHas('crop_recommendations', [
            'land_plot_id' => $plot->id,
            'crop_id' => Crop::query()->firstOrFail()->id,
            'match_score_pct' => 100,
        ]);
        $this->assertDatabaseHas('iot_devices', [
            'device_code' => 'NODE-INTEGRATION',
            'status' => 'online',
        ]);
    }
}
