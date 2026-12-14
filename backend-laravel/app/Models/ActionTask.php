<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ActionTask extends Model
{
    use HasPublicId;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'dose_kg_per_ha' => 'float',
            'dose_total_kg' => 'float',
            'due_at' => 'datetime',
            'validated_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function landPlot(): BelongsTo
    {
        return $this->belongsTo(LandPlot::class);
    }

    public function calculationRun(): BelongsTo
    {
        return $this->belongsTo(CalculationRun::class, 'run_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function validator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by_id');
    }
}
