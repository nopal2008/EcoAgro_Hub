<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SensorReading extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'iot_device_id',
        'soil_ph',
        'air_rain_ph',
        'soil_moisture_pct',
        'air_temp_c',
        'air_humidity_pct',
        'wind_speed_kmh',
        'wind_bearing_deg',
        'wind_direction',
        'recorded_at',
    ];

    protected function casts(): array
    {
        return [
            'soil_ph' => 'float',
            'air_rain_ph' => 'float',
            'soil_moisture_pct' => 'float',
            'air_temp_c' => 'float',
            'air_humidity_pct' => 'float',
            'wind_speed_kmh' => 'float',
            'wind_bearing_deg' => 'float',
            'recorded_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(IotDevice::class, 'iot_device_id');
    }
}
