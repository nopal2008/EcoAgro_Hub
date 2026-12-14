<?php

namespace Database\Seeders;

use App\Models\ActionTask;
use App\Models\Alert;
use App\Models\Company;
use App\Models\Crop;
use App\Models\CropSeasonFit;
use App\Models\Farm;
use App\Models\FormulaVersion;
use App\Models\IotDevice;
use App\Models\LandPlot;
use App\Models\ManualMeasurement;
use App\Models\Partnership;
use App\Models\SensorReading;
use App\Models\User;
use App\Models\WeatherApiSnapshot;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

class EcoAgroSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Setup Roles Spatie
        foreach (['client', 'agronomist', 'company_admin', 'super_admin'] as $role) {
            Role::firstOrCreate(['name' => $role]);
        }

        // 2. Mitra PT Pertanian (verified)
        $company = Company::firstOrCreate(
            ['name' => 'PT Pertanian Nusantara'],
            [
                'address' => 'Jl. Raya Agro Industri No. 12, Jawa Timur',
                'contact_phone' => '081234567890',
                'region_coverage' => 'Jawa Timur',
                'is_verified' => true,
                'is_active' => true,
            ]
        );

        // 3. Akun Demo (Petani, Agronomis, Company Admin, Super Admin)
        $farmer = User::firstOrCreate(
            ['email' => 'budi@ecoagro.test'],
            [
                'name' => 'Budi Santoso',
                'phone' => '081211112222',
                'password' => Hash::make('password'),
            ]
        );
        $farmer->assignRole('client');

        $agronomist = User::firstOrCreate(
            ['email' => 'ahmad@ptpertanian.test'],
            [
                'company_id' => $company->id,
                'name' => 'Dr. Ir. Ahmad Yani',
                'phone' => '081233334444',
                'password' => Hash::make('password'),
            ]
        );
        $agronomist->assignRole('agronomist');

        $companyAdmin = User::firstOrCreate(
            ['email' => 'admin@ptpertanian.test'],
            [
                'company_id' => $company->id,
                'name' => 'Siti Aminah',
                'phone' => '081255556666',
                'password' => Hash::make('password'),
            ]
        );
        $companyAdmin->assignRole('company_admin');

        $superAdmin = User::firstOrCreate(
            ['email' => 'superadmin@ecoagro.test'],
            [
                'name' => 'Super Admin EcoAgro',
                'phone' => '081299990000',
                'password' => Hash::make('password'),
            ]
        );
        $superAdmin->assignRole('super_admin');

        // 4. Partnership aktif + consent antara Budi & PT Pertanian Nusantara
        $partnership = Partnership::firstOrCreate(
            ['farmer_id' => $farmer->id, 'company_id' => $company->id],
            [
                'status' => 'active',
                'data_sharing_consent' => true,
                'consent_granted_at' => now(),
                'started_at' => now(),
            ]
        );

        // 5. Farm induk
        $farm = Farm::firstOrCreate(
            ['owner_id' => $farmer->id, 'name' => 'Kebun Sukamaju'],
            [
                'address' => 'Desa Sukamaju, Lumajang, Jawa Timur',
                'region_code' => '35.08.10.2001',
                'timezone' => 'Asia/Jakarta',
            ]
        );

        // 6. Formula Versions (Draft placeholders dari PRD Appendix A)
        FormulaVersion::firstOrCreate(
            ['code' => 'dolomite_dose', 'version' => 1],
            [
                'status' => 'draft',
                'source_ref' => 'PRD Appendix A placeholder (requires agronomist validation)',
                'params' => [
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
            ]
        );

        FormulaVersion::firstOrCreate(
            ['code' => 'spray_window', 'version' => 1],
            [
                'status' => 'draft',
                'source_ref' => 'PRD Appendix A placeholder',
                'params' => [
                    'windMaxKmh' => 15,
                    'rainProbMaxPct' => 60,
                    'slotHours' => 3,
                    'horizonHours' => 48,
                ],
            ]
        );

        FormulaVersion::firstOrCreate(
            ['code' => 'alerts', 'version' => 1],
            [
                'status' => 'draft',
                'source_ref' => 'PRD Appendix A placeholder',
                'params' => [
                    'phLow' => 5.5,
                    'phRecover' => 5.7,
                    'consecutive' => 3,
                    'windConsecutive' => 2,
                    'windMaxKmh' => 15,
                    'heavyRainProbPct' => 80,
                ],
            ]
        );

        // 7. Master Referensi Tanaman + Season Fits (PRD Appendix A)
        $crops = [
            [
                'name' => 'Jagung',
                'min_ph' => 5.50,
                'max_ph' => 6.80,
                'optimal_temp_min' => 21.0,
                'optimal_temp_max' => 32.0,
                'preferred_season' => 'Hujan',
                'growth_duration_days' => 100,
                'dolomite_factor' => 125.00,
                'fits' => ['dry' => 60, 'transition' => 85, 'wet' => 100],
            ],
            [
                'name' => 'Kedelai',
                'min_ph' => 5.80,
                'max_ph' => 6.80,
                'optimal_temp_min' => 23.0,
                'optimal_temp_max' => 30.0,
                'preferred_season' => 'Kemarau',
                'growth_duration_days' => 85,
                'dolomite_factor' => 125.00,
                'fits' => ['dry' => 70, 'transition' => 90, 'wet' => 90],
            ],
            [
                'name' => 'Kacang Tanah',
                'min_ph' => 5.50,
                'max_ph' => 6.50,
                'optimal_temp_min' => 24.0,
                'optimal_temp_max' => 32.0,
                'preferred_season' => 'Semua',
                'growth_duration_days' => 95,
                'dolomite_factor' => 125.00,
                'fits' => ['dry' => 70, 'transition' => 85, 'wet' => 85],
            ],
            [
                'name' => 'Cabai Rawit',
                'min_ph' => 6.00,
                'max_ph' => 7.00,
                'optimal_temp_min' => 22.0,
                'optimal_temp_max' => 28.0,
                'preferred_season' => 'Kemarau',
                'growth_duration_days' => 110,
                'dolomite_factor' => 125.00,
                'fits' => ['dry' => 85, 'transition' => 80, 'wet' => 65],
            ],
        ];

        foreach ($crops as $cropData) {
            $fits = $cropData['fits'];
            unset($cropData['fits']);
            $crop = Crop::firstOrCreate(['name' => $cropData['name']], $cropData);
            foreach ($fits as $phase => $fitPct) {
                CropSeasonFit::query()->updateOrInsert(
                    ['crop_id' => $crop->id, 'season_phase' => $phase],
                    ['fit_pct' => $fitPct]
                );
            }
        }

        // 8. Tiga Blok Lahan
        $blokA = LandPlot::firstOrCreate(
            ['plot_name' => 'Blok A - Sawah Barat'],
            [
                'user_id' => $farmer->id,
                'farm_id' => $farm->id,
                'company_id' => $company->id,
                'partnership_id' => $partnership->id,
                'region_code' => '35.08.10.2001',
                'bmkg_adm4_code' => '35.08.10.2001',
                'area_hectares' => 1.20,
                'center_lat' => -8.1335000,
                'center_lng' => 113.2230000,
                'geojson_polygon' => [
                    'type' => 'Polygon',
                    'coordinates' => [[
                        [113.2225, -8.1339],
                        [113.2235, -8.1339],
                        [113.2235, -8.1331],
                        [113.2225, -8.1331],
                        [113.2225, -8.1339],
                    ]],
                ],
                'active_mode' => 'iot',
                'soil_type' => 'loam',
                'target_ph' => 6.40,
                'risk_status' => 'optimal',
            ]
        );

        $blokB = LandPlot::firstOrCreate(
            ['plot_name' => 'Blok B - Lahan Sukamaju'],
            [
                'user_id' => $farmer->id,
                'farm_id' => $farm->id,
                'company_id' => $company->id,
                'partnership_id' => $partnership->id,
                'region_code' => '35.08.10.2001',
                'bmkg_adm4_code' => '35.08.10.2001',
                'area_hectares' => 0.50,
                'center_lat' => -8.1335000,
                'center_lng' => 113.2248000,
                'geojson_polygon' => [
                    'type' => 'Polygon',
                    'coordinates' => [[
                        [113.2243, -8.1339],
                        [113.2253, -8.1339],
                        [113.2253, -8.1331],
                        [113.2243, -8.1331],
                        [113.2243, -8.1339],
                    ]],
                ],
                'active_mode' => 'iot',
                'soil_type' => 'loam',
                'target_ph' => 6.40,
                'risk_status' => 'critical',
            ]
        );

        $blokC = LandPlot::firstOrCreate(
            ['plot_name' => 'Blok C - Lahan Timur Laut'],
            [
                'user_id' => $farmer->id,
                'farm_id' => $farm->id,
                'company_id' => $company->id,
                'partnership_id' => $partnership->id,
                'region_code' => '35.08.10.2001',
                'bmkg_adm4_code' => '35.08.10.2001',
                'area_hectares' => 0.85,
                'center_lat' => -8.1316000,
                'center_lng' => 113.2267000,
                'geojson_polygon' => [
                    'type' => 'Polygon',
                    'coordinates' => [[
                        [113.2262, -8.1320],
                        [113.2272, -8.1320],
                        [113.2272, -8.1312],
                        [113.2262, -8.1312],
                        [113.2262, -8.1320],
                    ]],
                ],
                'active_mode' => 'api',
                'soil_type' => 'loam',
                'target_ph' => 6.40,
                'risk_status' => 'warning',
            ]
        );

        // 9. Pengukuran manual pH untuk Blok C (mode API)
        ManualMeasurement::firstOrCreate(
            ['land_plot_id' => $blokC->id, 'method' => 'test_kit'],
            [
                'measured_by_id' => $farmer->id,
                'soil_ph' => 5.60,
                'measured_at' => now()->subDays(2),
                'note' => 'Pengukuran pH awal dengan test kit lapangan.',
            ]
        );

        // 10. Node IoT & Data Awal Blok B (token disimpan sebagai SHA-256 hash)
        $rawToken = 'ecoagro-iot-token-blok-b';
        $deviceB = IotDevice::firstOrCreate(
            ['device_code' => 'IOT-NODE-02'],
            [
                'land_plot_id' => $blokB->id,
                'api_token' => $rawToken,
                'token_hash' => hash('sha256', $rawToken),
                'token_prefix' => substr($rawToken, 0, 12),
                'connectivity' => 'wifi',
                'latitude' => -8.1335000,
                'longitude' => 113.2248000,
                'status' => 'online',
                'last_seen_at' => now(),
            ]
        );

        SensorReading::query()->firstOrCreate(
            ['iot_device_id' => $deviceB->id, 'recorded_at' => now()->startOfMinute()],
            [
                'soil_ph' => 5.20,
                'air_rain_ph' => 6.10,
                'soil_moisture_pct' => 68.00,
                'air_temp_c' => 28.40,
                'air_humidity_pct' => 86.00,
                'wind_speed_kmh' => 18.00,
                'wind_bearing_deg' => 45.00,
                'wind_direction' => 'NE',
                'quality' => 'ok',
                'ingested_at' => now(),
            ]
        );

        // 11. Snapshot Mode API (BMKG)
        WeatherApiSnapshot::create([
            'land_plot_id' => $blokB->id,
            'source' => 'BMKG',
            'valid_at' => now()->startOfHour(),
            'temperature_c' => 28.00,
            'rainfall_mm' => 12.50,
            'rain_probability_pct' => 75.00,
            'wind_speed_kmh' => 14.00,
            'wind_bearing_deg' => 45.00,
            'wind_direction' => 'NE',
            'solar_radiation' => 18.40,
            'ndvi_index' => null,
            'season_phase' => 'wet',
            'raw_payload' => ['note' => 'Initial seeded BMKG snapshot'],
            'fetched_at' => now(),
        ]);

        // 12. Alert & Action Task Awal
        Alert::firstOrCreate(
            ['land_plot_id' => $blokB->id, 'dedup_key' => "ph_drop:{$blokB->id}"],
            [
                'iot_device_id' => $deviceB->id,
                'source_mode' => 'iot',
                'alert_type' => 'ph_drop',
                'severity' => 'high',
                'state' => 'open',
                'title' => 'pH Tanah Turun di Blok B',
                'description' => 'pH tanah terdeteksi 5.2 (asam). Segera lakukan pengapuran dolomit sebelum hujan.',
                'opened_at' => now(),
            ]
        );

        ActionTask::firstOrCreate(
            ['land_plot_id' => $blokB->id, 'category' => 'soil_treatment', 'status' => 'pending'],
            [
                'created_by' => $agronomist->id,
                'title' => 'Pengapuran Dolomit - Blok B',
                'condition_detected' => 'pH Tanah 5.2 (Target optimal: 6.4)',
                'crop_impact' => 'Penyerapan pupuk NPK terhambat hingga 40%',
                'exact_action' => 'Taburkan 75 kg kapur dolomit merata untuk luas 0.50 Ha (150 kg/ha, draft formula).',
                'priority' => 'high',
                'dose_kg_per_ha' => 150.00,
                'dose_total_kg' => 75.00,
                'due_at' => now()->addDay(),
            ]
        );
    }
}
