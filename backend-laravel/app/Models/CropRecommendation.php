<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CropRecommendation extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'land_plot_id',
        'crop_id',
        'match_score_pct',
        'reasoning_summary',
        'calculated_at',
    ];

    protected function casts(): array
    {
        return [
            'match_score_pct' => 'float',
            'calculated_at' => 'datetime',
        ];
    }

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class);
    }

    public function landPlot(): BelongsTo
    {
        return $this->belongsTo(LandPlot::class);
    }
}
