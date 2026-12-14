<?php

namespace App\Services;

use App\Exceptions\ProblemException;

class GeoPolygonService
{
    private const MIN_LAT = -11.5;

    private const MAX_LAT = 6.5;

    private const MIN_LNG = 94.5;

    private const MAX_LNG = 141.5;

    private const MAX_AREA_HA = 500.0;

    private const EARTH_RADIUS_M = 6378137.0;

    /**
     * Validates a GeoJSON Polygon (WGS84, Indonesia bbox, closed ring, >= 3 distinct vertices,
     * no self-intersection, area <= 500 ha) and returns authoritative area_hectares + centroid.
     *
     * @return array{area_hectares: float, center_lat: float, center_lng: float}
     */
    public function validateAndMeasure(array $geojson): array
    {
        if (($geojson['type'] ?? null) !== 'Polygon') {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Geometri lahan harus bertipe GeoJSON Polygon.',
                'Invalid Plot Geometry'
            );
        }

        $coordinates = $geojson['coordinates'] ?? null;
        if (! is_array($coordinates) || empty($coordinates) || ! is_array($coordinates[0])) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Koordinat poligon tidak valid atau kosong.',
                'Invalid Plot Geometry'
            );
        }

        $ring = $coordinates[0];
        if (count($ring) < 4) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Poligon harus memiliki minimal 3 titik unik dan ring tertutup.',
                'Invalid Plot Geometry'
            );
        }

        $first = $ring[0];
        $last = $ring[count($ring) - 1];
        if (! is_array($first) || ! is_array($last) || count($first) < 2 || count($last) < 2) {
            throw new ProblemException('invalid_polygon', 422, 'Format titik koordinat [lng, lat] tidak valid.', 'Invalid Plot Geometry');
        }

        if ((float) $first[0] !== (float) $last[0] || (float) $first[1] !== (float) $last[1]) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Ring poligon harus tertutup (titik awal dan akhir harus sama).',
                'Invalid Plot Geometry'
            );
        }

        $uniquePoints = [];
        $sumLat = 0.0;
        $sumLng = 0.0;
        $vertexCount = count($ring) - 1;

        for ($i = 0; $i < $vertexCount; $i++) {
            $pt = $ring[$i];
            if (! is_array($pt) || count($pt) < 2 || ! is_numeric($pt[0]) || ! is_numeric($pt[1])) {
                throw new ProblemException('invalid_polygon', 422, 'Setiap titik harus berisi pasangan numerik [lng, lat].', 'Invalid Plot Geometry');
            }

            $lng = (float) $pt[0];
            $lat = (float) $pt[1];

            if ($lat < self::MIN_LAT || $lat > self::MAX_LAT || $lng < self::MIN_LNG || $lng > self::MAX_LNG) {
                throw new ProblemException(
                    'invalid_polygon',
                    422,
                    'Koordinat poligon berada di luar batas wilayah Indonesia (WGS84).',
                    'Invalid Plot Geometry'
                );
            }

            $uniquePoints["{$lng},{$lat}"] = true;
            $sumLng += $lng;
            $sumLat += $lat;
        }

        if (count($uniquePoints) < 3) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Poligon harus memiliki minimal 3 titik sudut yang berbeda.',
                'Invalid Plot Geometry'
            );
        }

        if ($this->hasSelfIntersection($ring)) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Poligon tidak valid karena garis tepi saling berpotongan (self-intersection).',
                'Invalid Plot Geometry'
            );
        }

        $areaSqMeters = $this->calculateRingAreaSqMeters($ring);
        $areaHa = round($areaSqMeters / 10000.0, 4);

        if ($areaHa <= 0) {
            throw new ProblemException('invalid_polygon', 422, 'Luas poligon harus lebih besar dari 0 Ha.', 'Invalid Plot Geometry');
        }

        if ($areaHa > self::MAX_AREA_HA) {
            throw new ProblemException(
                'invalid_polygon',
                422,
                'Luas poligon melebihi batas maksimal 500 Ha.',
                'Invalid Plot Geometry'
            );
        }

        return [
            'area_hectares' => $areaHa,
            'center_lat' => round($sumLat / $vertexCount, 7),
            'center_lng' => round($sumLng / $vertexCount, 7),
        ];
    }

    private function calculateRingAreaSqMeters(array $ring): float
    {
        $n = count($ring);
        if ($n < 4) {
            return 0.0;
        }

        $total = 0.0;
        for ($i = 0; $i < $n - 1; $i++) {
            $p1 = $ring[$i];
            $p2 = $ring[$i + 1];

            $lon1 = deg2rad((float) $p1[0]);
            $lat1 = deg2rad((float) $p1[1]);
            $lon2 = deg2rad((float) $p2[0]);
            $lat2 = deg2rad((float) $p2[1]);

            $total += ($lon2 - $lon1) * (2 + sin($lat1) + sin($lat2));
        }

        return abs($total * self::EARTH_RADIUS_M * self::EARTH_RADIUS_M / 2.0);
    }

    private function hasSelfIntersection(array $ring): bool
    {
        $edges = count($ring) - 1;
        for ($i = 0; $i < $edges; $i++) {
            $a1 = $ring[$i];
            $a2 = $ring[$i + 1];
            for ($j = $i + 2; $j < $edges; $j++) {
                if ($i === 0 && $j === $edges - 1) {
                    continue;
                }
                $b1 = $ring[$j];
                $b2 = $ring[$j + 1];
                if ($this->segmentsIntersect($a1, $a2, $b1, $b2)) {
                    return true;
                }
            }
        }

        return false;
    }

    private function segmentsIntersect(array $p1, array $p2, array $p3, array $p4): bool
    {
        $d1 = $this->direction($p3, $p4, $p1);
        $d2 = $this->direction($p3, $p4, $p2);
        $d3 = $this->direction($p1, $p2, $p3);
        $d4 = $this->direction($p1, $p2, $p4);

        return (($d1 > 0 && $d2 < 0) || ($d1 < 0 && $d2 > 0))
            && (($d3 > 0 && $d4 < 0) || ($d3 < 0 && $d4 > 0));
    }

    private function direction(array $a, array $b, array $c): float
    {
        return (((float) $c[0] - (float) $a[0]) * ((float) $b[1] - (float) $a[1]))
            - (((float) $b[0] - (float) $a[0]) * ((float) $c[1] - (float) $a[1]));
    }
}
