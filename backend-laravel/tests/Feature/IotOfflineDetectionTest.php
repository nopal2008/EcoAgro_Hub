<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\IotDevice;
use App\Models\LandPlot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IotOfflineDetectionTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_marks_only_stale_iot_devices_offline_and_deduplicates_alerts(): void
    {
        $user = User::factory()->create();
        $iotPlot = $this->createPlot($user, 'IoT Plot', 'iot');
        $staleDevice = $this->createDevice($iotPlot, 'NODE-STALE', 'stale-token', now()->subMinutes(16));
        $recentDevice = $this->createDevice($iotPlot, 'NODE-RECENT', 'recent-token', now()->subMinutes(5));

        $apiPlot = $this->createPlot($user, 'API Plot', 'api');
        $apiDevice = $this->createDevice($apiPlot, 'NODE-API', 'api-token', now()->subMinutes(30));

        $this->artisan('iot:mark-offline')
            ->assertExitCode(0)
            ->expectsOutput('Marked 1 IoT device(s) offline.');

        $this->assertDatabaseHas('iot_devices', ['id' => $staleDevice->id, 'status' => 'offline']);
        $this->assertDatabaseHas('iot_devices', ['id' => $recentDevice->id, 'status' => 'online']);
        $this->assertDatabaseHas('iot_devices', ['id' => $apiDevice->id, 'status' => 'online']);
        $this->assertDatabaseHas('alerts', [
            'land_plot_id' => $iotPlot->id,
            'alert_type' => 'device_offline',
            'is_resolved' => false,
        ]);

        $this->artisan('iot:mark-offline')->assertExitCode(0);
        $this->assertSame(
            1,
            Alert::query()
                ->where('land_plot_id', $iotPlot->id)
                ->where('alert_type', 'device_offline')
                ->count()
        );
    }

    public function test_new_sensor_reading_restores_device_and_resolves_offline_alert(): void
    {
        $user = User::factory()->create();
        $plot = $this->createPlot($user, 'Recovery Plot', 'iot');
        $device = $this->createDevice($plot, 'NODE-RECOVERY', 'recovery-token', now()->subMinutes(20));

        $this->artisan('iot:mark-offline')->assertExitCode(0);
        $this->assertDatabaseHas('alerts', [
            'land_plot_id' => $plot->id,
            'alert_type' => 'device_offline',
            'is_resolved' => false,
        ]);

        $this->withHeader('X-Device-Token', 'recovery-token')
            ->postJson('/api/iot/readings', [
                'soil_ph' => 6.1,
                'soil_moisture_pct' => 55,
                'air_temp_c' => 27,
                'air_humidity_pct' => 65,
                'wind_speed_kmh' => 4,
            ])
            ->assertCreated();

        $this->assertDatabaseHas('iot_devices', [
            'id' => $device->id,
            'status' => 'online',
        ]);
        $this->assertDatabaseHas('alerts', [
            'land_plot_id' => $plot->id,
            'alert_type' => 'device_offline',
            'is_resolved' => true,
        ]);
    }

    private function createPlot(User $user, string $name, string $mode): LandPlot
    {
        return LandPlot::query()->create([
            'user_id' => $user->id,
            'plot_name' => $name,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
            'active_mode' => $mode,
        ]);
    }

    private function createDevice(
        LandPlot $plot,
        string $code,
        string $token,
        \DateTimeInterface $lastSeenAt
    ): IotDevice {
        return IotDevice::query()->create([
            'land_plot_id' => $plot->id,
            'device_code' => $code,
            'api_token' => $token,
            'status' => 'online',
            'last_seen_at' => $lastSeenAt,
        ]);
    }
}
