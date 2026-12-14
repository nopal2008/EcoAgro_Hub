<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeviceCalibration extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'offset_value' => 'float',
            'slope_value' => 'float',
            'calibrated_at' => 'datetime',
            'next_due_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(IotDevice::class, 'iot_device_id');
    }

    public function performedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by_id');
    }
}
