<?php

namespace Tests\Feature;

use App\Models\Alert;
use App\Models\Company;
use App\Models\Crop;
use App\Models\Notification;
use App\Models\User;
use App\Models\WeatherApiSnapshot;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AllV1EndpointsSmokeTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_v1_endpoint_works_end_to_end(): void
    {
        // Health checks
        $this->getJson('/api/healthz')->assertOk()->assertJsonPath('status', 'ok');
        $this->getJson('/api/readyz')->assertOk()->assertJsonPath('status', 'ready');

        foreach (['client', 'agronomist', 'company_admin', 'super_admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }

        // Seed core actors
        $superAdmin = User::create(['name' => 'Super Admin', 'email' => 'sa@test.com', 'password' => Hash::make('password123')]);
        $superAdmin->assignRole('super_admin');

        $company = Company::create(['name' => 'PT Agro Mitra', 'region_coverage' => 'Jawa Timur', 'is_verified' => false, 'is_active' => true]);

        $companyAdmin = User::create(['company_id' => $company->id, 'name' => 'Company Admin', 'email' => 'ca@test.com', 'password' => Hash::make('password123')]);
        $companyAdmin->assignRole('company_admin');

        // M18: Verify company
        $this->actingAs($superAdmin, 'sanctum')
            ->patchJson("/api/v1/admin/companies/{$company->public_id}/verify", ['is_verified' => true])
            ->assertOk()
            ->assertJsonPath('is_verified', true);

        // M1: Invite agronomist staff
        $staffResp = $this->actingAs($companyAdmin, 'sanctum')
            ->postJson("/api/v1/companies/{$company->public_id}/staff", [
                'name' => 'Agronomis 1',
                'email' => 'agro1@test.com',
                'role' => 'agronomist',
                'password' => 'password123',
            ])->assertCreated();
        $agronomist = User::findOrFail($staffResp->json('id'));

        // M1: Register, Login, Refresh, Me, UpdateMe
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Smoke',
            'email' => 'smoke@test.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertCreated();

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'smoke@test.com',
            'password' => 'password123',
        ])->assertOk();

        $this->postJson('/api/v1/auth/refresh', [
            'refresh_token' => $login->json('refresh_token'),
        ])->assertOk();

        $farmer = User::findOrFail($reg->json('user.id'));

        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/me')->assertOk()->assertJsonPath('email', 'smoke@test.com');
        $this->actingAs($farmer, 'sanctum')->patchJson('/api/v1/me', ['phone' => '08123456789'])->assertOk()->assertJsonPath('phone', '08123456789');

        // M4: Crops & Formulas
        $cropResp = $this->actingAs($superAdmin, 'sanctum')->postJson('/api/v1/admin/crops', [
            'name' => 'Jagung Manis',
            'min_ph' => 5.5,
            'max_ph' => 6.8,
            'optimal_temp_min' => 21,
            'optimal_temp_max' => 32,
            'preferred_season' => 'Hujan',
            'growth_duration_days' => 100,
            'season_fits' => ['dry' => 60, 'transition' => 85, 'wet' => 100],
        ])->assertCreated();
        $cropId = $cropResp->json('id');

        $this->getJson('/api/v1/crops')->assertOk()->assertJsonCount(1, 'data');

        $formulaResp = $this->actingAs($agronomist, 'sanctum')->postJson('/api/v1/admin/formulas', [
            'code' => 'dolomite_dose',
            'params' => ['factorKgHaPerPh' => ['loam' => 125], 'roundTo' => 10, 'capKgHa' => 4000],
            'source_ref' => 'Balittanah draft',
        ])->assertCreated();
        $formulaPublicId = $formulaResp->json('public_id');

        $this->actingAs($agronomist, 'sanctum')->getJson('/api/v1/admin/formulas')->assertOk();
        $this->actingAs($agronomist, 'sanctum')->postJson("/api/v1/admin/formulas/{$formulaPublicId}/validate")->assertOk();

        // M3: Farms & Plots CRUD
        $farmResp = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/farms', [
            'name' => 'Kebun Smoke',
            'region_code' => '35.08.10.2001',
        ])->assertCreated();
        $farmId = $farmResp->json('public_id');

        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/farms')->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/farms/{$farmId}")->assertOk();
        $this->actingAs($farmer, 'sanctum')->patchJson("/api/v1/farms/{$farmId}", ['name' => 'Kebun Smoke Updated'])->assertOk();

        $plotResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok Smoke A',
            'soil_type' => 'loam',
            'target_ph' => 6.4,
            'geometry' => [
                'type' => 'Polygon',
                'coordinates' => [[
                    [113.2225, -8.1339],
                    [113.2235, -8.1339],
                    [113.2235, -8.1331],
                    [113.2225, -8.1331],
                    [113.2225, -8.1339],
                ]],
            ],
        ])->assertCreated();
        $plotId = $plotResp->json('id');
        $plotPublicId = $plotResp->json('public_id');

        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/plots')->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/plots?bbox=113.0,-8.5,113.5,-8.0')->assertOk()->assertJsonPath('type', 'FeatureCollection');
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}")->assertOk();
        $this->actingAs($farmer, 'sanctum')->patchJson("/api/v1/plots/{$plotPublicId}/mode", ['mode' => 'iot'])->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/dashboard")->assertOk();

        // M2: Companies & Partnerships + Consent + Link Plot
        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/companies?verified=true')->assertOk();
        $partResp = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/partnerships', [
            'company_id' => $company->public_id,
        ])->assertCreated();
        $partId = $partResp->json('public_id');

        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/partnerships')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->patchJson("/api/v1/partnerships/{$partId}", ['status' => 'active'])->assertOk();
        $this->actingAs($farmer, 'sanctum')->putJson("/api/v1/partnerships/{$partId}/consent", ['granted' => true])->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/partnership", ['partnership_id' => $partId])->assertOk();

        // M5: IoT Devices, Calibrations, Batch Ingest, Readings, Rotate, Delete
        $devResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/devices", [
            'device_code' => 'SMOKE-DEV-01',
            'connectivity' => 'wifi',
        ])->assertCreated();
        $devPublicId = $devResp->json('device.public_id');
        $devToken = $devResp->json('device_token');

        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/devices")->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/devices/{$devPublicId}/calibrations", [
            'sensor' => 'soil_ph',
            'method' => 'buffer_4_7',
            'offset_value' => 0.05,
            'calibrated_at' => now()->subDay()->toIso8601String(),
        ])->assertCreated();

        $this->withHeader('Authorization', "Bearer {$devToken}")
            ->postJson('/api/v1/iot/readings', [
                'readings' => [
                    ['recorded_at' => now()->subMinutes(10)->toIso8601String(), 'soil_ph' => 5.3, 'soil_moisture_pct' => 60, 'air_temp_c' => 28, 'wind_speed_kmh' => 10],
                ],
            ])->assertStatus(202);

        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/devices/{$devPublicId}/readings?bucket=raw")->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/devices/{$devPublicId}/readings?bucket=hour")->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/devices/{$devPublicId}/rotate-token")->assertOk();

        // M6: Manual Measurements
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/measurements", [
            'method' => 'lab',
            'soil_ph' => 5.4,
            'measured_at' => now()->subHour()->toIso8601String(),
            'lab_reference' => 'LAB-001',
        ])->assertCreated();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/measurements")->assertOk();

        // Seed weather snapshot for M7/M8/M16
        WeatherApiSnapshot::create([
            'land_plot_id' => $plotId,
            'source' => 'BMKG',
            'valid_at' => now()->addHours(3),
            'temperature_c' => 28.0,
            'rainfall_mm' => 5.0,
            'rain_probability_pct' => 40.0,
            'wind_speed_kmh' => 10.0,
            'season_phase' => 'wet',
            'fetched_at' => now(),
        ]);

        // M7, M8, M16: Weather, Decision Summary, Calculations, History, CSV Export
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/weather")->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/weather/history")->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/decision-summary")->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/calculations/dolomite")->assertCreated();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/calculations/spray_window")->assertCreated();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/calculations/crop_match")->assertCreated();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/calculations/water_balance")->assertCreated();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/calculations/harvest_projection")->assertCreated();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/history?metric=temp&compare=api")->assertOk();
        $this->actingAs($farmer, 'sanctum')->get("/api/v1/plots/{$plotPublicId}/export.csv")->assertOk();

        // M9: Alerts
        $alert = Alert::create([
            'land_plot_id' => $plotId,
            'source_mode' => 'iot',
            'alert_type' => 'ph_drop',
            'severity' => 'high',
            'state' => 'open',
            'dedup_key' => "ph_drop:{$plotId}",
            'title' => 'Test Alert',
            'description' => 'Test Desc',
            'opened_at' => now(),
        ]);
        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/alerts')->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/alerts/{$alert->public_id}/acknowledge")->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/alerts/{$alert->public_id}/resolve")->assertOk();

        // M10: Action Tasks
        $taskResp = $this->actingAs($agronomist, 'sanctum')->postJson("/api/v1/plots/{$plotId}/tasks", [
            'title' => 'Pengapuran',
            'condition_detected' => 'pH 5.3',
            'crop_impact' => 'Nutrisi terhambat',
            'exact_action' => 'Tabur dolomit',
            'priority' => 'high',
            'category' => 'soil_treatment',
        ])->assertCreated();
        $taskId = $taskResp->json('id');
        $taskPublicId = $taskResp->json('public_id');

        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotId}/tasks")->assertOk();
        $this->actingAs($agronomist, 'sanctum')->postJson("/api/v1/tasks/{$taskPublicId}/validate")->assertOk();
        $this->actingAs($farmer, 'sanctum')->patchJson("/api/v1/tasks/{$taskId}/status", ['status' => 'completed'])->assertOk();

        // M11: Notifications & SSE
        $notif = Notification::create([
            'user_id' => $farmer->id,
            'channel' => 'in_app',
            'type' => 'alert_opened',
            'title' => 'Peringatan pH',
            'status' => 'queued',
        ]);
        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/notifications')->assertOk();
        $this->actingAs($farmer, 'sanctum')->patchJson("/api/v1/notifications/{$notif->public_id}/read")->assertOk();
        $this->actingAs($farmer, 'sanctum')->putJson('/api/v1/me/notification-preferences', [
            'preferences' => [['channel' => 'in_app', 'enabled' => true, 'quiet_from' => '22:00', 'quiet_to' => '06:00']],
        ])->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/me/notification-preferences')->assertOk();
        $this->actingAs($farmer, 'sanctum')->get('/api/v1/stream')->assertOk();

        // M12: Uploads & Consultations
        $presign = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/uploads/presign', [
            'kind' => 'leaf_photo',
            'mime_type' => 'image/png',
            'size_bytes' => 512,
        ])->assertCreated();
        $attId = $presign->json('attachment.public_id');
        $this->actingAs($farmer, 'sanctum')->call('PUT', "/api/v1/uploads/{$attId}/content", [], [], [], ['CONTENT_TYPE' => 'image/png'], 'png-bytes')->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/uploads/{$attId}/confirm")->assertOk();

        $consResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotId}/consultations", [
            'subject' => 'Daun menguning',
        ])->assertCreated();
        $consId = $consResp->json('consultation.id');
        $consPublicId = $consResp->json('consultation.public_id');

        $msgResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/consultations/{$consId}/messages", [
            'message' => 'Mohon dicek',
            'attach_sensor_snapshot' => true,
        ])->assertCreated();
        $msgId = $msgResp->json('message.id');

        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/consultations/{$consId}/messages")->assertOk();
        $this->actingAs($agronomist, 'sanctum')->patchJson("/api/v1/consultation-messages/{$msgId}/diagnosis", [
            'is_agronomist_validated' => true,
        ])->assertOk();
        $this->actingAs($agronomist, 'sanctum')->postJson("/api/v1/consultations/{$consPublicId}/resolve")->assertOk();

        // M13: Field Visits
        $visitResp = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/visits', [
            'land_plot_id' => $plotId,
            'purpose' => 'Cek tanah lapangan',
        ])->assertCreated();
        $visitId = $visitResp->json('field_visit.id');

        $this->actingAs($farmer, 'sanctum')->getJson('/api/v1/visits')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->patchJson("/api/v1/visits/{$visitId}", [
            'status' => 'scheduled',
            'assigned_officer_id' => $agronomist->id,
            'scheduled_at' => now()->addDays(2)->toIso8601String(),
        ])->assertOk();

        // M14: Crop Cycles & Calendar
        $cycleResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/cycles", [
            'crop_id' => $cropId,
            'planting_date' => '2026-12-15',
        ])->assertCreated();
        $cyclePublicId = $cycleResp->json('public_id');

        $this->actingAs($farmer, 'sanctum')->patchJson("/api/v1/cycles/{$cyclePublicId}/phase", ['phase' => 'planting'])->assertOk();
        $this->actingAs($farmer, 'sanctum')->getJson("/api/v1/plots/{$plotPublicId}/calendar")->assertOk();

        // M15 & M17: Company Portal & Logistics
        $this->actingAs($companyAdmin, 'sanctum')->getJson('/api/v1/company/dashboard')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->getJson('/api/v1/company/plots')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->getJson('/api/v1/company/incidents')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->getJson('/api/v1/company/consultations')->assertOk();
        $this->actingAs($companyAdmin, 'sanctum')->getJson('/api/v1/company/harvest-forecast')->assertOk();

        $logResp = $this->actingAs($companyAdmin, 'sanctum')->postJson('/api/v1/company/logistics-jobs', [
            'crop_cycle_id' => $cyclePublicId,
            'job_type' => 'lime_delivery',
            'scheduled_at' => now()->addDays(3)->toIso8601String(),
            'quantity' => 500,
            'unit' => 'kg',
        ])->assertCreated();
        $logPublicId = $logResp->json('public_id');

        $this->actingAs($companyAdmin, 'sanctum')->patchJson("/api/v1/company/logistics-jobs/{$logPublicId}", ['status' => 'in_transit'])->assertOk();

        // M18 & M19: Admin & Audit
        $this->actingAs($superAdmin, 'sanctum')->getJson('/api/v1/admin/integration-runs')->assertOk();
        $this->actingAs($superAdmin, 'sanctum')->getJson('/api/v1/admin/audit-logs')->assertOk();

        // Cleanups: Delete device, Delete farm, Logout
        $this->actingAs($farmer, 'sanctum')->deleteJson("/api/v1/devices/{$devPublicId}")->assertOk();
        $this->actingAs($farmer, 'sanctum')->deleteJson("/api/v1/farms/{$farmId}")->assertOk();
        $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/auth/logout')->assertOk();
    }
}
