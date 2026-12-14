<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Crop extends Model
{
    protected $fillable = [
        'name',
        'min_ph',
        'max_ph',
        'optimal_temp_min',
        'optimal_temp_max',
        'preferred_season',
        'growth_duration_days',
        'dolomite_factor',
        'image_url',
    ];

    protected function casts(): array
    {
        return [
            'min_ph' => 'float',
            'max_ph' => 'float',
            'optimal_temp_min' => 'float',
            'optimal_temp_max' => 'float',
            'growth_duration_days' => 'integer',
            'dolomite_factor' => 'float',
        ];
    }

    public function seasonFits(): HasMany
    {
        return $this->hasMany(CropSeasonFit::class);
    }

    public function recommendations(): HasMany
    {
        return $this->hasMany(CropRecommendation::class);
    }

    public function cropCycles(): HasMany
    {
        return $this->hasMany(CropCycle::class);
    }
}
