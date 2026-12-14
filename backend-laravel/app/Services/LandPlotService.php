<?php

namespace App\Services;

use App\Models\LandPlot;
use App\Models\User;
use Illuminate\Validation\ValidationException;

class LandPlotService
{
    public function __construct(private readonly ExternalApiService $externalApi) {}

    public function create(User $user, array $data): array
    {
        [$latitude, $longitude, $areaHectares] = $this->geometryStats($data['geojson_polygon']);
        $soilEstimate = $this->externalApi->estimateSoil($latitude, $longitude);

        $plot = LandPlot::query()->create([
            'user_id' => $user->id,
            'company_id' => $user->company_id,
            'plot_name' => $data['plot_name'],
            'region_code' => $data['region_code'] ?? null,
            'area_hectares' => $areaHectares,
            'center_lat' => $latitude,
            'center_lng' => $longitude,
            'geojson_polygon' => $data['geojson_polygon'],
            'active_mode' => $data['active_mode'] ?? 'api',
            'soil_type' => $soilEstimate['soil_type'] ?? $data['soil_type'] ?? 'lempung',
            'soil_ph_estimate' => $soilEstimate['soil_ph'] ?? null,
        ]);

        return [
            'plot' => $plot,
            'soil_estimate' => $soilEstimate,
        ];
    }

    private function geometryStats(array $geojson): array
    {
        $rings = $geojson['coordinates'] ?? [];
        $outerRing = $rings[0] ?? [];
        if (count($outerRing) < 4 || $outerRing[0] !== end($outerRing)) {
            throw ValidationException::withMessages([
                'geojson_polygon.coordinates' => 'The outer polygon ring must be closed and have at least four points.',
            ]);
        }

        $centroidCoordinates = array_slice($outerRing, 0, -1);
        $longitude = array_sum(array_column($centroidCoordinates, 0)) / count($centroidCoordinates);
        $latitude = array_sum(array_column($centroidCoordinates, 1)) / count($centroidCoordinates);

        $areaSquareMeters = abs($this->ringArea($outerRing));
        foreach (array_slice($rings, 1) as $hole) {
            $areaSquareMeters -= abs($this->ringArea($hole));
        }

        if ($areaSquareMeters <= 0) {
            throw ValidationException::withMessages([
                'geojson_polygon.coordinates' => 'The polygon must have a positive area.',
            ]);
        }

        return [$latitude, $longitude, round($areaSquareMeters / 10000, 4)];
    }

    private function ringArea(array $ring): float
    {
        $sum = 0.0;
        $count = count($ring);

        for ($index = 0; $index < $count - 1; $index++) {
            [$longitude1, $latitude1] = $ring[$index];
            [$longitude2, $latitude2] = $ring[$index + 1];
            $sum += deg2rad($longitude2 - $longitude1)
                * (2 + sin(deg2rad($latitude1)) + sin(deg2rad($latitude2)));
        }

        return $sum * (6371008.8 ** 2) / 2;
    }
}
