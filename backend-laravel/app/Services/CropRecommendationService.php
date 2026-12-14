<?php

namespace App\Services;

use App\Contracts\AgronomyServiceInterface;
use App\Contracts\CropRecommendationRepositoryInterface;
use App\Contracts\CropRecommendationServiceInterface;
use App\Contracts\CropRepositoryInterface;
use App\Models\LandPlot;

class CropRecommendationService implements CropRecommendationServiceInterface
{
    public function __construct(
        private readonly CropRepositoryInterface $crops,
        private readonly CropRecommendationRepositoryInterface $recommendations,
        private readonly AgronomyServiceInterface $agronomy
    ) {}

    public function recalculate(
        LandPlot $plot,
        float $soilPh,
        float $tempC,
        string $season = 'Hujan'
    ): array {
        $calculatedAt = now();
        $results = [];
        $rows = [];

        foreach ($this->crops->all() as $crop) {
            $result = $this->agronomy->scoreCrop($crop, $soilPh, $tempC, $season);
            $results[] = [
                'crop' => $result['crop'],
                'match_score_pct' => $result['match_score_pct'],
                'reasoning' => $result['reasoning'],
            ];
            $rows[] = [
                'land_plot_id' => $plot->id,
                'crop_id' => $result['crop_id'],
                'match_score_pct' => $result['match_score_pct'],
                'reasoning_summary' => $result['reasoning_summary'],
                'calculated_at' => $calculatedAt,
            ];
        }

        usort($results, fn (array $a, array $b): int => $b['match_score_pct'] <=> $a['match_score_pct']);
        $this->recommendations->replaceForLandPlot((int) $plot->id, $rows);

        return $results;
    }
}
