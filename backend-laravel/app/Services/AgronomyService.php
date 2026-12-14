<?php

namespace App\Services;

use App\Contracts\AgronomyServiceInterface;
use App\Models\Crop;

class AgronomyService implements AgronomyServiceInterface
{
    public function __construct(
        private readonly ?FormulaService $formulas = null
    ) {}

    public function calculateDolomite(
        float $currentPh,
        float $targetPh,
        float $areaHectares,
        string $soilType = 'loam'
    ): array {
        $resolved = ($this->formulas ?? new FormulaService)->resolve('dolomite_dose');
        $params = $resolved['params'];
        $factors = $params['factorKgHaPerPh'] ?? [
            'loam' => 125,
            'lempung' => 125,
            'sandy' => 100,
            'berpasir' => 100,
            'peat' => 150,
            'gambut' => 150,
            'clay' => 150,
            'liat' => 150,
        ];
        $roundTo = max(1, (int) ($params['roundTo'] ?? 10));
        $capKgHa = (float) ($params['capKgHa'] ?? 4000);

        if ($currentPh >= $targetPh || $areaHectares <= 0) {
            return [
                'needs_liming' => false,
                'delta_ph' => 0.0,
                'dose_kg_per_ha' => 0.0,
                'dosage_kg' => 0.0,
                'dose_total_kg' => 0.0,
                'soil_factor' => (float) ($factors[strtolower($soilType)] ?? 125),
                'needs_review' => false,
                'formula_version_id' => $resolved['formula']?->id,
                'validated' => $resolved['validated'],
                'message' => 'pH tanah sudah optimal, tidak perlu pengapuran.',
            ];
        }

        $factor = (float) ($factors[strtolower($soilType)] ?? $factors['loam'] ?? 125);
        $deltaPh = round($targetPh - $currentPh, 2);
        $rawPerHa = $deltaPh * $factor;
        $dosePerHa = round($rawPerHa / $roundTo) * $roundTo;
        $doseTotal = round($dosePerHa * $areaHectares, 2);
        $needsReview = $dosePerHa > $capKgHa;

        return [
            'needs_liming' => true,
            'delta_ph' => $deltaPh,
            'dose_kg_per_ha' => $dosePerHa,
            'dosage_kg' => $doseTotal,
            'dose_total_kg' => $doseTotal,
            'soil_factor' => $factor,
            'needs_review' => $needsReview,
            'formula_version_id' => $resolved['formula']?->id,
            'validated' => $resolved['validated'],
            'message' => "Taburkan {$doseTotal} kg kapur dolomit ({$dosePerHa} kg/Ha) merata untuk luas {$areaHectares} Ha minimal 3 hari sebelum pemupukan.",
        ];
    }

    public function evaluateSprayWindow(float $windSpeedKmh, float $rainProbabilityPct = 0): array
    {
        $resolved = ($this->formulas ?? new FormulaService)->resolve('spray_window');
        $params = $resolved['params'];
        $windMax = (float) ($params['windMaxKmh'] ?? 15);
        $rainMax = (float) ($params['rainProbMaxPct'] ?? 60);

        if ($windSpeedKmh > $windMax) {
            return [
                'is_safe' => false,
                'risk' => 'spray_drift',
                'formula_version_id' => $resolved['formula']?->id,
                'validated' => $resolved['validated'],
                'reason' => "Kecepatan angin {$windSpeedKmh} km/jam terlalu kencang (>{$windMax} km/jam).",
                'recommendation' => 'Tunda penyemprotan hari ini agar obat tidak terbawa angin. Jadwalkan ulang saat angin tenang.',
            ];
        }

        if ($rainProbabilityPct > $rainMax) {
            return [
                'is_safe' => false,
                'risk' => 'wash_off',
                'formula_version_id' => $resolved['formula']?->id,
                'validated' => $resolved['validated'],
                'reason' => "Peluang hujan {$rainProbabilityPct}% melebihi batas aman (>{$rainMax}%).",
                'recommendation' => 'Tunda penyemprotan untuk menghindari pencucian pestisida oleh hujan.',
            ];
        }

        return [
            'is_safe' => true,
            'risk' => 'none',
            'formula_version_id' => $resolved['formula']?->id,
            'validated' => $resolved['validated'],
            'reason' => 'Angin tenang dan peluang hujan rendah.',
            'recommendation' => 'Kondisi aman untuk melakukan penyemprotan pupuk daun atau pestisida.',
        ];
    }

    public function scoreCrop(Crop $crop, float $soilPh, float $tempC, string $season, bool $phEstimated = false): array
    {
        $distanceOutside = 0.0;
        $notes = [];

        if ($soilPh < (float) $crop->min_ph) {
            $distanceOutside = (float) $crop->min_ph - $soilPh;
            $notes[] = 'Tanah sedikit terlalu asam';
        } elseif ($soilPh > (float) $crop->max_ph) {
            $distanceOutside = $soilPh - (float) $crop->max_ph;
            $notes[] = 'Tanah terlalu basa';
        } else {
            $notes[] = 'pH ideal';
        }

        $phFit = max(0.0, 100.0 - (40.0 * $distanceOutside));

        $seasonPhase = $this->normalizeSeasonPhase($season);
        $seasonFitRow = null;
        if ($crop->relationLoaded('seasonFits')) {
            $seasonFitRow = $crop->seasonFits->firstWhere('season_phase', $seasonPhase);
        } elseif ($crop->exists && Crop::getConnectionResolver() !== null) {
            $seasonFitRow = $crop->seasonFits()->where('season_phase', $seasonPhase)->first();
        }

        if ($seasonFitRow) {
            $seasonFit = (float) $seasonFitRow->fit_pct;
        } else {
            $seasonFit = ($crop->preferred_season === 'Semua' || strcasecmp($crop->preferred_season, $season) === 0)
                ? 100.0
                : 70.0;
        }

        $score = (0.7 * $phFit) + (0.3 * $seasonFit);

        if ($tempC < (float) $crop->optimal_temp_min || $tempC > (float) $crop->optimal_temp_max) {
            $notes[] = 'Suhu di luar rentang optimal';
        }

        $notes[] = "Kesesuaian musim ({$seasonPhase}): {$seasonFit}%";

        if ($phEstimated) {
            $score = min(85.0, $score);
            $notes[] = 'Skor dibatasi maks 85% karena pH masih estimasi';
        }

        $finalScore = max(0.0, min(100.0, round($score, 1)));
        $summary = implode('; ', $notes).'.';

        return [
            'crop' => $crop->name,
            'match_score_pct' => $finalScore,
            'reasoning' => $summary,
            'crop_id' => $crop->id,
            'reasoning_summary' => $summary,
            'ph_fit' => round($phFit, 1),
            'season_fit' => round($seasonFit, 1),
        ];
    }

    private function normalizeSeasonPhase(string $season): string
    {
        $normalized = strtolower(trim($season));

        return match ($normalized) {
            'dry', 'kemarau' => 'dry',
            'transition', 'pancaroba' => 'transition',
            default => 'wet',
        };
    }
}
