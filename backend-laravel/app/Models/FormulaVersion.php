<?php

namespace App\Models;

use App\Models\Concerns\HasPublicId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FormulaVersion extends Model
{
    use HasPublicId;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'params' => 'array',
            'version' => 'integer',
            'validated_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    public function validatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'validated_by_id');
    }

    public function runs(): HasMany
    {
        return $this->hasMany(CalculationRun::class);
    }
}
