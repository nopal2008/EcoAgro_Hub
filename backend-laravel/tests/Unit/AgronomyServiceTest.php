<?php

namespace Tests\Unit;

use App\Models\Crop;
use App\Services\AgronomyService;
use PHPUnit\Framework\TestCase;

class AgronomyServiceTest extends TestCase
{
    public function test_it_calculates_dolomite_dosage_from_formula_params_and_boundaries(): void
    {
        $service = new AgronomyService;

        // deltaPh = 6.2 - 5.2 = 1.0, loam/lempung factor = 125 -> round10(125) = 130 kg/ha * 2 ha = 260 kg
        $result = $service->calculateDolomite(
            currentPh: 5.2,
            targetPh: 6.2,
            areaHectares: 2,
            soilType: 'lempung'
        );

        $this->assertTrue($result['needs_liming']);
        $this->assertSame(130.0, $result['dose_kg_per_ha']);
        $this->assertSame(260.0, $result['dosage_kg']);
        $this->assertFalse($result['validated']);

        // Boundary: ph == target or area == 0 -> no liming
        $optimal = $service->calculateDolomite(6.4, 6.4, 2.0, 'loam');
        $this->assertFalse($optimal['needs_liming']);
        $this->assertSame(0.0, $optimal['dosage_kg']);

        $zeroArea = $service->calculateDolomite(5.0, 6.4, 0.0, 'loam');
        $this->assertFalse($zeroArea['needs_liming']);
        $this->assertSame(0.0, $zeroArea['dosage_kg']);
    }

    public function test_spray_window_boundaries_per_prd(): void
    {
        $service = new AgronomyService;

        // PRD M8: safe if wind <= 15 km/h AND rain probability <= 60%
        $boundarySafe = $service->evaluateSprayWindow(windSpeedKmh: 15, rainProbabilityPct: 60);
        $this->assertTrue($boundarySafe['is_safe']);
        $this->assertSame('none', $boundarySafe['risk']);

        $rainUnsafe = $service->evaluateSprayWindow(windSpeedKmh: 5, rainProbabilityPct: 61);
        $this->assertFalse($rainUnsafe['is_safe']);
        $this->assertSame('wash_off', $rainUnsafe['risk']);

        $windUnsafe = $service->evaluateSprayWindow(windSpeedKmh: 16, rainProbabilityPct: 10);
        $this->assertFalse($windUnsafe['is_safe']);
        $this->assertSame('spray_drift', $windUnsafe['risk']);
    }

    public function test_it_scores_crop_and_caps_estimated_ph(): void
    {
        $crop = new Crop([
            'name' => 'Jagung',
            'min_ph' => 5.5,
            'max_ph' => 6.8,
            'optimal_temp_min' => 21,
            'optimal_temp_max' => 32,
            'preferred_season' => 'Hujan',
        ]);

        // Ideal pH + matching season = 100
        $ideal = (new AgronomyService)->scoreCrop($crop, 6.2, 26, 'Hujan', false);
        $this->assertSame(100.0, $ideal['match_score_pct']);

        // Estimated pH -> capped at 85 per PRD M8
        $estimated = (new AgronomyService)->scoreCrop($crop, 6.2, 26, 'Hujan', true);
        $this->assertSame(85.0, $estimated['match_score_pct']);
    }
}
