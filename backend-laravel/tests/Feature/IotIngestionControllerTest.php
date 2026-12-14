<?php

namespace Tests\Feature;

use App\Contracts\IotIngestionServiceInterface;
use App\Contracts\SystemCheckServiceInterface;
use App\Exceptions\InvalidDeviceTokenException;
use App\Models\IotDevice;
use App\Services\IotIngestionService;
use App\Services\SystemCheckService;
use Mockery;
use Tests\TestCase;

class IotIngestionControllerTest extends TestCase
{
    public function test_repository_and_service_interfaces_resolve_through_the_container(): void
    {
        $this->assertInstanceOf(
            IotIngestionService::class,
            $this->app->make(IotIngestionServiceInterface::class)
        );
        $this->assertInstanceOf(
            SystemCheckService::class,
            $this->app->make(SystemCheckServiceInterface::class)
        );
    }

    public function test_it_returns_201_when_sensor_data_is_ingested(): void
    {
        $device = new IotDevice(['device_code' => 'NODE-001']);
        $service = Mockery::mock(IotIngestionServiceInterface::class);
        $service->shouldReceive('authenticateDevice')->once()->with('device-secret')->andReturn($device);
        $service->shouldReceive('ingest')->once()->with(
            $device,
            Mockery::on(fn (array $data): bool => $data['soil_ph'] === 6.2)
        )->andReturn([
            'status' => 'ingested',
            'device' => 'NODE-001',
            'plot' => 'Plot A',
            'risk_status' => 'optimal',
            'reading_id' => 7,
            'agronomy' => ['top_crops' => []],
            'spore_drift_gis' => ['triggered' => false],
            'alerts_triggered_count' => 0,
        ]);

        $this->app->instance(IotIngestionServiceInterface::class, $service);

        $this->withHeader('X-Device-Token', 'device-secret')
            ->postJson('/api/iot/readings', $this->validPayload())
            ->assertCreated()
            ->assertJsonPath('status', 'ingested')
            ->assertJsonPath('device', 'NODE-001');
    }

    public function test_it_returns_401_for_an_invalid_device_token(): void
    {
        $service = Mockery::mock(IotIngestionServiceInterface::class);
        $service->shouldReceive('authenticateDevice')
            ->once()
            ->with('invalid')
            ->andThrow(new InvalidDeviceTokenException('Invalid token.'));
        $service->shouldNotReceive('ingest');
        $this->app->instance(IotIngestionServiceInterface::class, $service);

        $this->withHeader('X-Device-Token', 'invalid')
            ->postJson('/api/iot/readings', $this->validPayload())
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Device token tidak valid.');
    }

    public function test_it_returns_validation_errors_for_invalid_sensor_payload(): void
    {
        $device = new IotDevice(['device_code' => 'NODE-001']);
        $service = Mockery::mock(IotIngestionServiceInterface::class);
        $service->shouldReceive('authenticateDevice')->once()->andReturn($device);
        $service->shouldNotReceive('ingest');
        $this->app->instance(IotIngestionServiceInterface::class, $service);

        $this->withHeader('X-Device-Token', 'device-secret')
            ->postJson('/api/iot/readings', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'soil_ph',
                'soil_moisture_pct',
                'air_temp_c',
                'air_humidity_pct',
                'wind_speed_kmh',
            ]);
    }

    private function validPayload(): array
    {
        return [
            'soil_ph' => 6.2,
            'air_rain_ph' => null,
            'soil_moisture_pct' => 60,
            'air_temp_c' => 28,
            'air_humidity_pct' => 65,
            'wind_speed_kmh' => 5,
            'wind_bearing_deg' => 45,
            'wind_direction' => 'NE',
        ];
    }
}
