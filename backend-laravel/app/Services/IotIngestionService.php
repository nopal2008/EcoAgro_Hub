<?php

namespace App\Services;

use App\Contracts\ActionTaskRepositoryInterface;
use App\Contracts\AgronomyServiceInterface;
use App\Contracts\AlertRepositoryInterface;
use App\Contracts\CropRecommendationServiceInterface;
use App\Contracts\IotDeviceRepositoryInterface;
use App\Contracts\IotIngestionServiceInterface;
use App\Contracts\LandPlotRepositoryInterface;
use App\Contracts\SensorReadingRepositoryInterface;
use App\Contracts\SporeDriftServiceInterface;
use App\Events\SensorDataUpdated;
use App\Exceptions\InvalidDeviceTokenException;
use App\Models\IotDevice;
use Illuminate\Support\Facades\DB;

class IotIngestionService implements IotIngestionServiceInterface
{
    public function __construct(
        private readonly IotDeviceRepositoryInterface $devices,
        private readonly SensorReadingRepositoryInterface $readings,
        private readonly LandPlotRepositoryInterface $landPlots,
        private readonly AlertRepositoryInterface $alerts,
        private readonly ActionTaskRepositoryInterface $actionTasks,
        private readonly AgronomyServiceInterface $agronomy,
        private readonly CropRecommendationServiceInterface $cropRecommendations,
        private readonly SporeDriftServiceInterface $sporeDrift
    ) {}

    public function authenticateDevice(string $token): IotDevice
    {
        $device = $this->devices->findByToken($token);
        if (! $device) {
            throw new InvalidDeviceTokenException('Device token tidak valid.');
        }

        return $device;
    }

    public function ingest(IotDevice $device, array $data): array
    {
        $result = DB::transaction(function () use ($device, $data): array {
            $plot = $device->landPlot;
            if (! $plot) {
                throw new \LogicException("IoT device {$device->id} does not have an associated land plot.");
            }

            $reading = $this->readings->createForDevice($device, $data);
            $this->devices->markOnline($device);
            if (! $this->devices->hasOfflineDevicesForPlot((int) $plot->id)) {
                $this->alerts->resolveOpenDeviceOfflineForPlot((int) $plot->id);
            }

            $latestWeather = $this->landPlots->latestWeather($plot);
            $rainProbability = (float) ($latestWeather?->rain_probability_pct ?? 0);
            $dolomite = $this->agronomy->calculateDolomite(
                currentPh: (float) $data['soil_ph'],
                targetPh: 6.2,
                areaHectares: (float) $plot->area_hectares,
                soilType: (string) $plot->soil_type
            );
            $sprayWindow = $this->agronomy->evaluateSprayWindow(
                (float) $data['wind_speed_kmh'],
                $rainProbability
            );

            $riskLevel = 'optimal';
            $triggeredAlerts = 0;

            if ((float) $data['soil_ph'] < 5.5) {
                $riskLevel = 'critical';
                $this->alerts->updateOrCreate(
                    ['land_plot_id' => $plot->id, 'alert_type' => 'ph_drop', 'is_resolved' => false],
                    [
                        'source_mode' => 'iot',
                        'severity' => 'critical',
                        'title' => "pH Tanah Kritis ({$data['soil_ph']}) di {$plot->plot_name}",
                        'description' => $dolomite['message'],
                    ]
                );
                $this->actionTasks->updateOrCreate(
                    ['land_plot_id' => $plot->id, 'category' => 'soil_treatment', 'status' => 'pending'],
                    [
                        'title' => "Pengapuran Dolomit - {$plot->plot_name}",
                        'condition_detected' => "pH Tanah {$data['soil_ph']} (Target optimal: 6.2)",
                        'crop_impact' => 'Penyerapan pupuk NPK terhambat dan risiko keracunan aluminium meningkat',
                        'exact_action' => $dolomite['message'],
                        'priority' => 'high',
                        'due_at' => now()->addDay(),
                    ]
                );
                $triggeredAlerts++;
            }

            if (! $sprayWindow['is_safe']) {
                if ($riskLevel === 'optimal') {
                    $riskLevel = 'warning';
                }

                $this->alerts->updateOrCreate(
                    ['land_plot_id' => $plot->id, 'alert_type' => 'high_wind', 'is_resolved' => false],
                    [
                        'source_mode' => 'iot',
                        'severity' => 'medium',
                        'title' => 'Tunda Penyemprotan (Angin Kencang / Potensi Hujan)',
                        'description' => $sprayWindow['reason'].' '.$sprayWindow['recommendation'],
                    ]
                );
                $this->actionTasks->updateOrCreate(
                    ['land_plot_id' => $plot->id, 'category' => 'spray_window', 'status' => 'pending'],
                    [
                        'title' => "Tunda Pemupukan Semprot - {$plot->plot_name}",
                        'condition_detected' => $sprayWindow['reason'],
                        'crop_impact' => 'Pestisida/pupuk daun terbuang terbawa angin (spray drift)',
                        'exact_action' => $sprayWindow['recommendation'],
                        'priority' => 'medium',
                        'due_at' => now()->addHours(18),
                    ]
                );
                $triggeredAlerts++;
            }

            $this->landPlots->updateRiskStatus((int) $plot->id, $riskLevel);
            $recommendations = $this->cropRecommendations->recalculate(
                plot: $plot,
                soilPh: (float) $data['soil_ph'],
                tempC: (float) $data['air_temp_c'],
                season: $latestWeather?->season_phase ?? 'Hujan'
            );

            return [
                'plot' => $plot,
                'reading' => $reading,
                'risk_level' => $riskLevel,
                'dolomite' => $dolomite,
                'spray_window' => $sprayWindow,
                'recommendations' => $recommendations,
                'triggered_alerts_count' => $triggeredAlerts,
            ];
        });

        SensorDataUpdated::dispatch($result['reading']->loadMissing('device'));

        $sporeAnalysis = ['triggered' => false];
        if ((float) $data['air_humidity_pct'] >= 80 && isset($data['wind_bearing_deg'])) {
            $sporeAnalysis = $this->sporeDrift->analyze(
                origin: $result['plot'],
                windBearingDeg: (float) $data['wind_bearing_deg'],
                radiusMeters: 500
            );
        }

        return [
            'status' => 'ingested',
            'device' => $device->device_code,
            'plot' => $result['plot']->plot_name,
            'risk_status' => $result['risk_level'],
            'reading_id' => $result['reading']->id,
            'agronomy' => [
                'dolomite' => $result['dolomite'],
                'spray_window' => $result['spray_window'],
                'top_crops' => array_slice($result['recommendations'], 0, 3),
            ],
            'spore_drift_gis' => $sporeAnalysis,
            'alerts_triggered_count' => $result['triggered_alerts_count'],
        ];
    }
}
