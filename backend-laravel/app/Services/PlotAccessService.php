<?php

namespace App\Services;

use App\Models\LandPlot;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class PlotAccessService
{
    public function visiblePlots(User $user): Builder
    {
        if ($user->hasRole('super_admin')) {
            return LandPlot::query();
        }

        if ($user->hasAnyRole(['agronomist', 'company_admin'])) {
            if (! $user->company_id) {
                return LandPlot::query()->whereRaw('1 = 0');
            }

            // Hard rule (PRD §3 & M2): active partnership AND data_sharing_consent = true
            return LandPlot::query()->whereHas('partnership', function (Builder $query) use ($user): void {
                $query->where('company_id', $user->company_id)
                    ->where('status', 'active')
                    ->where('data_sharing_consent', true);
            });
        }

        return LandPlot::query()->where('user_id', $user->id);
    }

    public function findVisiblePlotOrFail(User $user, int|string $plotIdentifier): LandPlot
    {
        return $this->visiblePlots($user)
            ->byIdentifier($plotIdentifier)
            ->firstOrFail();
    }
}
