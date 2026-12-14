<?php

namespace App\Repositories;

use App\Contracts\CropRecommendationRepositoryInterface;
use App\Models\CropRecommendation;
use Illuminate\Support\Facades\DB;

class EloquentCropRecommendationRepository implements CropRecommendationRepositoryInterface
{
    public function replaceForLandPlot(int $landPlotId, array $recommendations): void
    {
        DB::transaction(function () use ($landPlotId, $recommendations): void {
            CropRecommendation::query()
                ->where('land_plot_id', $landPlotId)
                ->delete();

            if ($recommendations !== []) {
                CropRecommendation::query()->insert($recommendations);
            }
        });
    }
}
