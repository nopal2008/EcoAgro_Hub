<?php

namespace App\Services;

use App\Models\Alert;
use App\Models\LandPlot;
use App\Models\SensorReading;

class AlertEvaluatorService
{
    public function __construct(
        private readonly FormulaService $formulas,
    ) {}

    public function evaluatePlot(LandPlot $plot): array
    {
        $params = $this->formulas->resolve('alerts')['params'];
        $phLow = (float) ($params['phLow'] ?? 5.5);
        $phRecover = (float) ($params['phRecover'] ?? 5.7);
        $phConsecutive = max(1, (int) ($params['consecutive'] ?? 3));
        $windConsecutive = max(1, (int) ($params['windConsecutive'] ?? 2));
        $windMax = (float) ($params['windMaxKmh'] ?? 15.0);
        $heavyRainProb = (float) ($params['heavyRainProbPct'] ?? 80.0);

        $deviceIds = $plot->iotDevices()->whereNull('revoked_at')->pluck('id');
        $recentOkReadings = $deviceIds->isNotEmpty()
            ? SensorReading::query()
                ->whereIn('iot_device_id', $deviceIds)
                ->where('quality', 'ok')
                ->orderByDesc('recorded_at')
                ->limit(10)
                ->get()
            : collect();

        $events = [];

        // 1. pH drop with hysteresis
        $phReadings = $recentOkReadings->filter(fn ($r) => $r->soil_ph !== null)->values();
        if ($phReadings->isNotEmpty()) {
            $latestPh = (float) $phReadings->first()->soil_ph;
            $topN = $phReadings->take($phConsecutive);

            if ($topN->count() >= $phConsecutive && $topN->every(fn ($r) => (float) $r->soil_ph < $phLow)) {
                $this->openAlert(
                    plot: $plot,
                    deviceId: $phReadings->first()->iot_device_id,
                    sourceMode: 'iot',
                    alertType: 'ph_drop',
                    severity: $latestPh < 5.0 ? 'critical' : 'high',
                    title: "pH Tanah Rendah ({$latestPh}) di {$plot->plot_name}",
                    description: "Terdeteksi {$phConsecutive} pembacaan berturut-turut pH < {$phLow}. Lakukan pemeriksaan dan pengapuran dolomit.",
                    snapshot: ['soil_ph' => $latestPh, 'threshold' => $phLow]
                );
                $events[] = 'ph_drop:open';
            } elseif ($latestPh >= $phRecover) {
                $this->resolveAlert($plot, 'ph_drop');
                $events[] = 'ph_drop:resolved';
            }
        }

        // 2. High wind with hysteresis (2 consecutive readings > 15 km/h)
        $windReadings = $recentOkReadings->filter(fn ($r) => $r->wind_speed_kmh !== null)->values();
        if ($windReadings->isNotEmpty()) {
            $latestWind = (float) $windReadings->first()->wind_speed_kmh;
            $topWind = $windReadings->take($windConsecutive);

            if ($topWind->count() >= $windConsecutive && $topWind->every(fn ($r) => (float) $r->wind_speed_kmh > $windMax)) {
                $this->openAlert(
                    plot: $plot,
                    deviceId: $windReadings->first()->iot_device_id,
                    sourceMode: 'iot',
                    alertType: 'high_wind',
                    severity: 'medium',
                    title: "Angin Kencang ({$latestWind} km/jam) di {$plot->plot_name}",
                    description: "Kecepatan angin melebihi {$windMax} km/jam selama {$windConsecutive} pembacaan berturut-turut. Tunda penyemprotan.",
                    snapshot: ['wind_speed_kmh' => $latestWind, 'threshold' => $windMax]
                );
                $events[] = 'high_wind:open';
            } elseif ($latestWind <= $windMax) {
                $this->resolveAlert($plot, 'high_wind');
                $events[] = 'high_wind:resolved';
            }
        }

        // 3. Heavy rain probability > 80%
        $latestWeather = $plot->weatherSnapshots()->latest('fetched_at')->first();
        if ($latestWeather && $latestWeather->rain_probability_pct !== null) {
            $rainProb = (float) $latestWeather->rain_probability_pct;
            if ($rainProb > $heavyRainProb) {
                $this->openAlert(
                    plot: $plot,
                    deviceId: null,
                    sourceMode: 'api',
                    alertType: 'heavy_rain',
                    severity: 'medium',
                    title: "Potensi Hujan Lebat ({$rainProb}%) di {$plot->plot_name}",
                    description: "Peluang hujan melebihi {$heavyRainProb}%. Pastikan drainase lancar dan tunda penyemprotan.",
                    snapshot: ['rain_probability_pct' => $rainProb, 'threshold' => $heavyRainProb]
                );
                $events[] = 'heavy_rain:open';
            } else {
                $this->resolveAlert($plot, 'heavy_rain');
                $events[] = 'heavy_rain:resolved';
            }
        }

        $riskStatus = $this->syncPlotRiskStatus($plot);

        return [
            'risk_status' => $riskStatus,
            'events' => $events,
        ];
    }

    public function syncPlotRiskStatus(LandPlot $plot): string
    {
        $openSeverities = Alert::query()
            ->where('land_plot_id', $plot->id)
            ->where('is_resolved', false)
            ->where('state', '!=', 'resolved')
            ->pluck('severity');

        $risk = 'optimal';
        if ($openSeverities->contains('critical') || $openSeverities->contains('high')) {
            $risk = 'critical';
        } elseif ($openSeverities->contains('medium')) {
            $risk = 'warning';
        }

        $plot->update(['risk_status' => $risk]);

        return $risk;
    }

    private function openAlert(
        LandPlot $plot,
        ?int $deviceId,
        string $sourceMode,
        string $alertType,
        string $severity,
        string $title,
        string $description,
        array $snapshot,
    ): Alert {
        $dedupKey = "{$alertType}:{$plot->id}";

        $existing = Alert::query()
            ->where('land_plot_id', $plot->id)
            ->where('dedup_key', $dedupKey)
            ->where('state', '!=', 'resolved')
            ->where('is_resolved', false)
            ->first();

        if ($existing) {
            $existing->update([
                'severity' => $severity,
                'title' => $title,
                'description' => $description,
                'metric_snapshot' => $snapshot,
            ]);

            return $existing;
        }

        return Alert::query()->create([
            'land_plot_id' => $plot->id,
            'iot_device_id' => $deviceId,
            'source_mode' => $sourceMode,
            'alert_type' => $alertType,
            'severity' => $severity,
            'state' => 'open',
            'dedup_key' => $dedupKey,
            'title' => $title,
            'description' => $description,
            'metric_snapshot' => $snapshot,
            'is_resolved' => false,
            'opened_at' => now(),
        ]);
    }

    private function resolveAlert(LandPlot $plot, string $alertType): void
    {
        Alert::query()
            ->where('land_plot_id', $plot->id)
            ->where('alert_type', $alertType)
            ->where('is_resolved', false)
            ->update([
                'state' => 'resolved',
                'is_resolved' => true,
                'resolved_at' => now(),
            ]);
    }
}
