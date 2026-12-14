<?php

namespace App\Services;

use App\Exceptions\ProblemException;
use App\Models\ActionTask;
use App\Models\CalculationRun;
use App\Models\Crop;
use App\Models\CropRecommendation;
use App\Models\LandPlot;
use App\Models\User;

class DecisionEngineService
{
    public function __construct(
        private readonly ConditionResolverService $resolver,
        private readonly FormulaService $formulas,
        private readonly AgronomyService $agronomy,
    ) {}

    public function runDolomite(LandPlot $plot, ?User $actor = null): CalculationRun
    {
        $resolved = $this->resolver->resolve($plot);
        $soilPh = $resolved['metrics']['soil_ph'];

        if ($resolved['dose_locked'] || $soilPh['value'] === null) {
            throw new ProblemException(
                'dose_locked',
                409,
                'Perhitungan dosis dolomit dikunci karena pH tanah berasal dari estimasi atau belum tersedia. Silakan input pengukuran pH manual (test kit/lab) atau hubungkan sensor IoT.',
                'Dose Calculation Locked',
                ['dose_locked' => true, 'ph_source' => $soilPh['source']]
            );
        }

        $targetPh = (float) ($plot->target_ph ?? 6.4);
        $calc = $this->agronomy->calculateDolomite(
            currentPh: (float) $soilPh['value'],
            targetPh: $targetPh,
            areaHectares: (float) $plot->area_hectares,
            soilType: (string) $plot->soil_type,
        );

        $activeCycle = $plot->cropCycles()->where('status', 'active')->first();
        $cycleWarning = null;
        if ($activeCycle && in_array($activeCycle->current_phase, ['planting', 'maintenance'], true)) {
            $cycleWarning = 'Siklus tanam aktif sedang pada fase '.$activeCycle->current_phase.'. Kapur dolomit bereaksi lambat; konsultasikan aplikasi dengan agronomis.';
        }

        $outputs = array_merge($calc, [
            'cycle_warning' => $cycleWarning,
            'dose_locked' => false,
        ]);

        $dataSource = $soilPh['source'] === 'iot' ? 'iot' : 'manual';

        $run = CalculationRun::query()->create([
            'land_plot_id' => $plot->id,
            'kind' => 'dolomite',
            'formula_version_id' => $calc['formula_version_id'],
            'data_source' => $dataSource,
            'confidence' => $soilPh['confidence'],
            'inputs' => [
                'soil_ph' => $soilPh['value'],
                'soil_ph_source' => $soilPh['source'],
                'target_ph' => $targetPh,
                'area_hectares' => (float) $plot->area_hectares,
                'soil_type' => $plot->soil_type,
            ],
            'outputs' => $outputs,
            'created_by_id' => $actor?->id,
        ]);

        // Deduplicated system task per (plot, category, day)
        if ($calc['needs_liming'] && $calc['dose_kg_per_ha'] > 0) {
            $existingToday = ActionTask::query()
                ->where('land_plot_id', $plot->id)
                ->where('category', 'soil_treatment')
                ->whereDate('created_at', now()->toDateString())
                ->whereIn('status', ['pending', 'in_progress'])
                ->first();

            if (! $existingToday) {
                ActionTask::query()->create([
                    'land_plot_id' => $plot->id,
                    'run_id' => $run->id,
                    'created_by' => $actor?->id,
                    'title' => "Pengapuran Dolomit - {$plot->plot_name}",
                    'condition_detected' => "pH Tanah {$soilPh['value']} (Target: {$targetPh})",
                    'crop_impact' => 'pH asam menghambat penyerapan hara NPK dan meningkatkan risiko keracunan Al.',
                    'exact_action' => $calc['message'],
                    'priority' => $calc['delta_ph'] >= 1.0 ? 'high' : 'medium',
                    'category' => 'soil_treatment',
                    'status' => 'pending',
                    'dose_kg_per_ha' => $calc['dose_kg_per_ha'],
                    'dose_total_kg' => $calc['dose_total_kg'],
                    'due_at' => now()->addDay(),
                ]);
            }
        }

        return $run;
    }

    public function runSprayWindow(LandPlot $plot, ?User $actor = null): CalculationRun
    {
        $resolved = $this->resolver->resolve($plot);
        $formula = $this->formulas->resolve('spray_window');
        $params = $formula['params'];
        $windMax = (float) ($params['windMaxKmh'] ?? 15);
        $rainMax = (float) ($params['rainProbMaxPct'] ?? 60);
        $slotHours = max(1, (int) ($params['slotHours'] ?? 3));
        $horizonHours = max($slotHours, (int) ($params['horizonHours'] ?? 48));

        $snapshots = $plot->weatherSnapshots()
            ->where(function ($q): void {
                $q->where('valid_at', '>=', now()->subHours(3))
                    ->orWhere('fetched_at', '>=', now()->subHours(6));
            })
            ->orderBy('valid_at')
            ->limit(24)
            ->get();

        $slots = [];
        $now = now()->startOfHour();
        $slotCount = (int) floor($horizonHours / $slotHours);

        for ($i = 0; $i < $slotCount; $i++) {
            $slotStart = $now->copy()->addHours($i * $slotHours);
            $slotEnd = $slotStart->copy()->addHours($slotHours);

            $matched = $snapshots->first(function ($snap) use ($slotStart, $slotEnd): bool {
                $ts = $snap->valid_at ?? $snap->fetched_at;

                return $ts && $ts->betweenIncluded($slotStart, $slotEnd);
            });

            $wind = $matched?->wind_speed_kmh ?? $resolved['metrics']['wind_speed_kmh']['value'] ?? 0.0;
            $rainProb = $matched?->rain_probability_pct ?? $resolved['metrics']['rain_probability_pct']['value'] ?? 0.0;

            $isSafe = ((float) $wind <= $windMax) && ((float) $rainProb <= $rainMax);
            $slots[] = [
                'start_at' => $slotStart->toIso8601String(),
                'end_at' => $slotEnd->toIso8601String(),
                'wind_speed_kmh' => (float) $wind,
                'rain_probability_pct' => (float) $rainProb,
                'is_safe' => $isSafe,
                'risk' => (float) $wind > $windMax ? 'spray_drift' : ((float) $rainProb > $rainMax ? 'wash_off' : 'none'),
            ];
        }

        $bestWindow = collect($slots)->firstWhere('is_safe', true);
        $currentEval = $this->agronomy->evaluateSprayWindow(
            (float) ($resolved['metrics']['wind_speed_kmh']['value'] ?? 0),
            (float) ($resolved['metrics']['rain_probability_pct']['value'] ?? 0)
        );

        return CalculationRun::query()->create([
            'land_plot_id' => $plot->id,
            'kind' => 'spray_window',
            'formula_version_id' => $formula['formula']?->id,
            'data_source' => $resolved['effective_mode'] === 'iot' ? 'iot' : 'api',
            'confidence' => $resolved['metrics']['wind_speed_kmh']['confidence'],
            'inputs' => [
                'wind_speed_kmh' => $resolved['metrics']['wind_speed_kmh']['value'],
                'rain_probability_pct' => $resolved['metrics']['rain_probability_pct']['value'],
                'wind_max_kmh' => $windMax,
                'rain_prob_max_pct' => $rainMax,
            ],
            'outputs' => [
                'current' => $currentEval,
                'best_window' => $bestWindow,
                'slots' => $slots,
                'validated' => $formula['validated'],
            ],
            'created_by_id' => $actor?->id,
        ]);
    }

    public function runCropMatch(LandPlot $plot, ?User $actor = null): CalculationRun
    {
        $resolved = $this->resolver->resolve($plot);
        $soilPh = $resolved['metrics']['soil_ph'];
        $phValue = (float) ($soilPh['value'] ?? 6.0);
        $phEstimated = in_array($soilPh['source'], ['estimate', 'none'], true);
        $tempC = (float) ($resolved['metrics']['temperature_c']['value'] ?? 27.0);
        $season = (string) ($resolved['metrics']['season_phase']['value'] ?? 'wet');

        $crops = Crop::query()->with('seasonFits')->get();
        $scored = $crops->map(fn (Crop $crop) => $this->agronomy->scoreCrop($crop, $phValue, $tempC, $season, $phEstimated))
            ->sortByDesc('match_score_pct')
            ->values()
            ->all();

        $dataSource = match ($soilPh['source']) {
            'iot' => 'iot',
            'manual' => 'manual',
            default => 'api',
        };

        $run = CalculationRun::query()->create([
            'land_plot_id' => $plot->id,
            'kind' => 'crop_match',
            'formula_version_id' => null,
            'data_source' => $dataSource,
            'confidence' => $soilPh['confidence'],
            'inputs' => [
                'soil_ph' => $phValue,
                'soil_ph_source' => $soilPh['source'],
                'temperature_c' => $tempC,
                'season_phase' => $season,
            ],
            'outputs' => [
                'ph_estimated' => $phEstimated,
                'recommendations' => $scored,
                'validated' => false,
            ],
            'created_by_id' => $actor?->id,
        ]);

        foreach ($scored as $item) {
            CropRecommendation::query()->updateOrCreate(
                ['land_plot_id' => $plot->id, 'crop_id' => $item['crop_id']],
                [
                    'run_id' => $run->id,
                    'match_score_pct' => $item['match_score_pct'],
                    'reasoning_summary' => $item['reasoning_summary'],
                    'calculated_at' => now(),
                ]
            );
        }

        return $run;
    }

    public function runWaterBalance(LandPlot $plot, ?User $actor = null): CalculationRun
    {
        $resolved = $this->resolver->resolve($plot);
        $rain = $resolved['metrics']['rainfall_mm']['value'];
        $et0 = $resolved['metrics']['et0_fao_evapotranspiration']['value'];
        $moisture = $resolved['metrics']['soil_moisture_pct']['value'];

        $balance = ($rain !== null && $et0 !== null) ? round($rain - $et0, 2) : null;
        $advice = match (true) {
            $balance === null => 'not_available',
            $balance < -2.0 || ($moisture !== null && $moisture < 35) => 'irrigate',
            $balance > 15.0 || ($moisture !== null && $moisture > 85) => 'drain',
            default => 'balanced',
        };

        return CalculationRun::query()->create([
            'land_plot_id' => $plot->id,
            'kind' => 'water_balance',
            'formula_version_id' => null,
            'data_source' => $resolved['effective_mode'] === 'iot' ? 'iot' : 'api',
            'confidence' => $balance !== null ? 0.70 : 0.0,
            'inputs' => [
                'rainfall_mm' => $rain,
                'et0_mm' => $et0,
                'soil_moisture_pct' => $moisture,
            ],
            'outputs' => [
                'water_balance_mm' => $balance,
                'advice' => $advice,
                'validated' => false,
            ],
            'created_by_id' => $actor?->id,
        ]);
    }

    public function runHarvestProjection(LandPlot $plot, ?User $actor = null): CalculationRun
    {
        $cycle = $plot->cropCycles()->with('crop')->where('status', 'active')->first();

        $outputs = $cycle
            ? [
                'crop_name' => $cycle->crop?->name,
                'planting_date' => $cycle->planting_date?->toDateString(),
                'estimated_harvest_date' => $cycle->estimated_harvest_date?->toDateString(),
                'estimated_yield_tons' => $cycle->estimated_yield_tons,
                'yield_note' => $cycle->estimated_yield_tons === null ? 'not_available_until_validated_yield_factors' : null,
                'validated' => false,
            ]
            : [
                'status' => 'no_active_cycle',
                'estimated_harvest_date' => null,
                'estimated_yield_tons' => null,
                'validated' => false,
            ];

        return CalculationRun::query()->create([
            'land_plot_id' => $plot->id,
            'kind' => 'harvest_projection',
            'formula_version_id' => null,
            'data_source' => 'manual',
            'confidence' => $cycle ? 0.80 : 0.0,
            'inputs' => [
                'crop_cycle_id' => $cycle?->id,
                'area_hectares' => (float) $plot->area_hectares,
            ],
            'outputs' => $outputs,
            'created_by_id' => $actor?->id,
        ]);
    }

    public function buildDecisionSummary(LandPlot $plot, ?string $requestedMode = null): array
    {
        $resolved = $this->resolver->resolve($plot, $requestedMode);
        $soilPh = $resolved['metrics']['soil_ph'];

        $dolomite = null;
        if (! $resolved['dose_locked'] && $soilPh['value'] !== null) {
            $dolomite = $this->agronomy->calculateDolomite(
                currentPh: (float) $soilPh['value'],
                targetPh: (float) ($plot->target_ph ?? 6.4),
                areaHectares: (float) $plot->area_hectares,
                soilType: (string) $plot->soil_type,
            );
        }

        $wind = $resolved['metrics']['wind_speed_kmh']['value'];
        $rainProb = $resolved['metrics']['rain_probability_pct']['value'] ?? 0.0;
        $sprayWindow = $wind !== null
            ? $this->agronomy->evaluateSprayWindow((float) $wind, (float) $rainProb)
            : null;

        return [
            'plot' => [
                'id' => $plot->id,
                'public_id' => $plot->public_id,
                'plot_name' => $plot->plot_name,
                'area_hectares' => (float) $plot->area_hectares,
                'soil_type' => $plot->soil_type,
                'target_ph' => (float) ($plot->target_ph ?? 6.4),
                'active_mode' => $plot->active_mode,
                'risk_status' => $plot->risk_status,
            ],
            'conditions' => $resolved,
            'dose_locked' => $resolved['dose_locked'],
            'agronomy' => [
                'dolomite' => $dolomite,
                'spray_window' => $sprayWindow,
            ],
            'alerts' => $plot->alerts()
                ->where('state', '!=', 'resolved')
                ->where('is_resolved', false)
                ->latest()
                ->limit(20)
                ->get(),
            'pending_tasks' => $plot->actionTasks()
                ->whereIn('status', ['pending', 'in_progress'])
                ->orderBy('due_at')
                ->limit(20)
                ->get(),
            'crop_recommendations' => $plot->cropRecommendations()
                ->with('crop')
                ->orderByDesc('match_score_pct')
                ->limit(3)
                ->get(),
        ];
    }
}
