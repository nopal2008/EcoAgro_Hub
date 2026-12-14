<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CropCycle extends Model
{
    use HasPublicId;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'planting_date' => 'date',
            'estimated_harvest_date' => 'date',
            'actual_harvest_date' => 'date',
            'estimated_yield_tons' => 'float',
            'actual_yield_tons' => 'float',
        ];
    }

    public function landPlot(): BelongsTo
    {
        return $this->belongsTo(LandPlot::class);
    }

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class);
    }

    public function phases(): HasMany
    {
        return $this->hasMany(CyclePhasePlan::class);
    }

    public function logisticsJobs(): HasMany
    {
        return $this->hasMany(LogisticsJob::class);
    }
}
