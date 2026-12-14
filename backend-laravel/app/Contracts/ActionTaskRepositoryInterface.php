<?php

namespace App\Contracts;

use App\Models\ActionTask;

interface ActionTaskRepositoryInterface
{
    public function updateOrCreate(array $attributes, array $values): ActionTask;
}
