<?php

namespace App\Services;

use App\Models\FormulaVersion;

class FormulaService
{
    /**
     * Resolves the latest validated formula for the given code, falling back to latest draft
     * (with validated = false) per PRD M4 (BE-REF-04).
     *
     * @return array{formula: ?FormulaVersion, params: array, validated: bool}
     */
    public function resolve(string $code): array
    {
        if (FormulaVersion::getConnectionResolver() === null) {
            return [
                'formula' => null,
                'params' => $this->defaultPlaceholderParams($code),
                'validated' => false,
            ];
        }

        $validated = FormulaVersion::query()
            ->where('code', $code)
            ->where('status', 'validated')
            ->orderByDesc('version')
            ->first();

        if ($validated) {
            return [
                'formula' => $validated,
                'params' => $validated->params ?? [],
                'validated' => true,
            ];
        }

        $draft = FormulaVersion::query()
            ->where('code', $code)
            ->where('status', 'draft')
            ->orderByDesc('version')
            ->first();

        if ($draft) {
            return [
                'formula' => $draft,
                'params' => $draft->params ?? [],
                'validated' => false,
            ];
        }

        return [
            'formula' => null,
            'params' => $this->defaultPlaceholderParams($code),
            'validated' => false,
        ];
    }

    private function defaultPlaceholderParams(string $code): array
    {
        return match ($code) {
            'dolomite_dose' => [
                'factorKgHaPerPh' => [
                    'loam' => 125,
                    'lempung' => 125,
                    'sandy' => 100,
                    'berpasir' => 100,
                    'peat' => 150,
                    'gambut' => 150,
                    'clay' => 150,
                    'liat' => 150,
                ],
                'roundTo' => 10,
                'capKgHa' => 4000,
            ],
            'spray_window' => [
                'windMaxKmh' => 15,
                'rainProbMaxPct' => 60,
                'slotHours' => 3,
                'horizonHours' => 48,
            ],
            'alerts' => [
                'phLow' => 5.5,
                'phRecover' => 5.7,
                'consecutive' => 3,
                'windConsecutive' => 2,
                'windMaxKmh' => 15,
                'heavyRainProbPct' => 80,
            ],
            default => [],
        };
    }
}
