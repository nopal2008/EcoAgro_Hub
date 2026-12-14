<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class IotDevice extends Model
{
    use HasPublicId;

    protected $fillable = [
        'public_id',
        'land_plot_id',
        'device_code',
        'api_token',
        'token_hash',
        'token_prefix',
        'connectivity',
        'firmware_version',
        'latitude',
        'longitude',
        'status',
        'last_seen_at',
        'revoked_at',
    ];

    protected $hidden = [
        'api_token',
        'token_hash',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'last_seen_at' => 'datetime',
            'revoked_at' => 'datetime',
        ];
    }

    public function landPlot(): BelongsTo
    {
        return $this->belongsTo(LandPlot::class);
    }

    public function readings(): HasMany
    {
        return $this->hasMany(SensorReading::class);
    }

    public function calibrations(): HasMany
    {
        return $this->hasMany(DeviceCalibration::class);
    }
}
