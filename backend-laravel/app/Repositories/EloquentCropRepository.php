<?php

namespace App\Repositories;

use App\Contracts\CropRepositoryInterface;
use App\Models\Crop;
use Illuminate\Database\Eloquent\Collection;

class EloquentCropRepository implements CropRepositoryInterface
{
    public function all(): Collection
    {
        return Crop::query()->orderBy('id')->get();
    }
}
