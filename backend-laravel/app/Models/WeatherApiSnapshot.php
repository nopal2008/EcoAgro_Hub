<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WeatherApiSnapshot extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'raw_payload' => 'array',
            'temperature_c' => 'float',
            'rainfall_mm' => 'float',
            'rain_probability_pct' => 'float',
            'wind_speed_kmh' => 'float',
            'wind_bearing_deg' => 'float',
            'solar_radiation' => 'float',
            'ndvi_index' => 'float',
            'valid_at' => 'datetime',
            'fetched_at' => 'datetime',
        ];
    }

    public function landPlot(): BelongsTo
    {
        return $this->belongsTo(LandPlot::class);
    }
}
