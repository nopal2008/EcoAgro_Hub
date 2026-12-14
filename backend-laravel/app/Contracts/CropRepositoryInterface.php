<?php

namespace App\Contracts;

use Illuminate\Database\Eloquent\Collection;

interface CropRepositoryInterface
{
    public function all(): Collection;
}
