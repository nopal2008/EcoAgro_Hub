<?php

namespace App\Models\Concerns;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

trait HasPublicId
{
    public static function bootHasPublicId(): void
    {
        static::creating(function (Model $model): void {
            if (empty($model->public_id)) {
                $model->public_id = (string) Str::uuid();
            }
        });
    }

    public function scopeByIdentifier($query, string|int $identifier)
    {
        if (is_numeric($identifier)) {
            return $query->where('id', (int) $identifier);
        }

        return $query->where('public_id', (string) $identifier);
    }
}
