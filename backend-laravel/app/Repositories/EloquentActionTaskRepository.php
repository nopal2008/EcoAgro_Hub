<?php

namespace App\Repositories;

use App\Contracts\ActionTaskRepositoryInterface;
use App\Models\ActionTask;

class EloquentActionTaskRepository implements ActionTaskRepositoryInterface
{
    public function updateOrCreate(array $attributes, array $values): ActionTask
    {
        return ActionTask::query()->updateOrCreate($attributes, $values);
    }
}
