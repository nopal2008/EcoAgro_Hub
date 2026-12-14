<?php

namespace App\Events;

use App\Models\SensorReading;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class SensorDataUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public readonly SensorReading $reading) {}

    public function broadcastOn(): array
    {
        return [new PrivateChannel('plot.'.$this->reading->device->land_plot_id)];
    }

    public function broadcastAs(): string
    {
        return 'sensor.data.updated';
    }

    public function broadcastWith(): array
    {
        return [
            'reading' => $this->reading->only([
                'id',
                'soil_ph',
                'soil_moisture_pct',
                'air_temp_c',
                'air_humidity_pct',
                'wind_speed_kmh',
                'wind_bearing_deg',
                'wind_direction',
                'recorded_at',
            ]),
            'device_code' => $this->reading->device->device_code,
        ];
    }
}
