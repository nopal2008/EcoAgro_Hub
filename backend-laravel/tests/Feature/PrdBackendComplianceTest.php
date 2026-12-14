<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Crop;
use App\Models\FormulaVersion;
use App\Models\IotDevice;
use App\Models\LandPlot;
use App\Models\Partnership;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PrdBackendComplianceTest extends TestCase
{
    use RefreshDatabase;

    private function seedRoles(): void
    {
        foreach (['client', 'agronomist', 'company_admin', 'super_admin'] as $role) {
            Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
        }
    }

    public function test_refresh_token_rotation_and_reuse_revokes_entire_family(): void
    {
        $this->seedRoles();

        $register = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Uji',
            'email' => 'petani@ecoagro.test',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ])->assertCreated();

        $firstRefresh = $register->json('refresh_token');
        $this->assertNotEmpty($firstRefresh);

        // Rotate once -> succeeds
        $rotated = $this->postJson('/api/v1/auth/refresh', [
            'refresh_token' => $firstRefresh,
        ])->assertOk();

        $secondRefresh = $rotated->json('refresh_token');
        $this->assertNotEquals($firstRefresh, $secondRefresh);

        // Reuse the first (already rotated) refresh token -> 401 and revokes entire family
        $this->postJson('/api/v1/auth/refresh', [
            'refresh_token' => $firstRefresh,
        ])->assertStatus(401)->assertJsonPath('code', 'refresh_token_reused');

        // Even the second token is now revoked because the whole family was compromised
        $this->postJson('/api/v1/auth/refresh', [
            'refresh_token' => $secondRefresh,
        ])->assertStatus(401);
    }

    public function test_tenant_consent_enforcement_for_company_agronomist(): void
    {
        $this->seedRoles();

        $company = Company::create(['name' => 'PT Mitra Test', 'is_verified' => true, 'is_active' => true]);
        $farmer = User::create(['name' => 'Petani A', 'email' => 'a@test.com', 'password' => Hash::make('secret123')]);
        $farmer->assignRole('client');

        $agronomist = User::create([
            'company_id' => $company->id,
            'name' => 'Agronomis A',
            'email' => 'agro@test.com',
            'password' => Hash::make('secret123'),
        ]);
        $agronomist->assignRole('agronomist');

        // Farmer creates farm & plot
        $farmResp = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/farms', [
            'name' => 'Kebun Utara',
            'region_code' => '35.08.10.2001',
        ])->assertCreated();

        $plotResp = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/farms/{$farmResp->json('public_id')}/plots", [
            'name' => 'Blok 1',
            'soil_type' => 'loam',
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

        $plotPublicId = $plotResp->json('public_id');
        $this->assertGreaterThan(0, $plotResp->json('area_hectares'));

        // Agronomist cannot see plot yet (no partnership)
        $this->actingAs($agronomist, 'sanctum')
            ->getJson("/api/v1/plots/{$plotPublicId}/decision-summary")
            ->assertNotFound();

        // Farmer requests partnership -> company accepts -> farmer links plot (still NO consent)
        $partResp = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/partnerships', [
            'company_id' => $company->public_id,
        ])->assertCreated();
        $partnershipPublicId = $partResp->json('public_id');

        $this->actingAs($agronomist, 'sanctum')->patchJson("/api/v1/partnerships/{$partnershipPublicId}", [
            'status' => 'active',
        ])->assertOk();

        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plotPublicId}/partnership", [
            'partnership_id' => $partnershipPublicId,
        ])->assertOk();

        // Still denied because data_sharing_consent = false
        $this->actingAs($agronomist, 'sanctum')
            ->getJson("/api/v1/plots/{$plotPublicId}/decision-summary")
            ->assertNotFound();

        // Farmer grants consent -> Agronomist immediately gets access
        $this->actingAs($farmer, 'sanctum')->putJson("/api/v1/partnerships/{$partnershipPublicId}/consent", [
            'granted' => true,
        ])->assertOk();

        $this->actingAs($agronomist, 'sanctum')
            ->getJson("/api/v1/plots/{$plotPublicId}/decision-summary")
            ->assertOk();

        // Farmer revokes consent -> immediately blocked on next request
        $this->actingAs($farmer, 'sanctum')->putJson("/api/v1/partnerships/{$partnershipPublicId}/consent", [
            'granted' => false,
        ])->assertOk();

        $this->actingAs($agronomist, 'sanctum')
            ->getJson("/api/v1/plots/{$plotPublicId}/decision-summary")
            ->assertNotFound();
    }

    public function test_dolomite_dose_locked_on_estimated_ph_and_unlocked_by_manual_measurement_and_formula_validation(): void
    {
        $this->seedRoles();

        $farmer = User::create(['name' => 'Petani B', 'email' => 'b@test.com', 'password' => Hash::make('secret123')]);
        $farmer->assignRole('client');

        $agronomist = User::create(['name' => 'Agro B', 'email' => 'agrob@test.com', 'password' => Hash::make('secret123')]);
        $agronomist->assignRole('agronomist');

        $formula = FormulaVersion::create([
            'code' => 'dolomite_dose',
            'version' => 1,
            'status' => 'draft',
            'params' => [
                'factorKgHaPerPh' => ['loam' => 125],
                'roundTo' => 10,
                'capKgHa' => 4000,
            ],
        ]);

        $plot = LandPlot::create([
            'user_id' => $farmer->id,
            'plot_name' => 'Blok Uji Dosis',
            'area_hectares' => 2.0,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
            'soil_type' => 'loam',
            'target_ph' => 6.4,
            'soil_ph_estimate' => 5.2,
            'active_mode' => 'api',
        ]);

        // With only estimated pH -> 409 dose_locked
        $this->actingAs($farmer, 'sanctum')
            ->postJson("/api/v1/plots/{$plot->public_id}/calculations/dolomite")
            ->assertStatus(409)
            ->assertJsonPath('code', 'dose_locked');

        // Submit manual pH -> unlocks dolomite calculation (still draft -> validated: false)
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plot->public_id}/measurements", [
            'method' => 'test_kit',
            'soil_ph' => 5.2,
            'measured_at' => now()->subHour()->toIso8601String(),
        ])->assertCreated();

        $draftRun = $this->actingAs($farmer, 'sanctum')
            ->postJson("/api/v1/plots/{$plot->public_id}/calculations/dolomite")
            ->assertCreated();

        $this->assertFalse($draftRun->json('outputs.validated'));
        $this->assertEquals(150, $draftRun->json('outputs.dose_kg_per_ha'));
        $this->assertEquals(300, $draftRun->json('outputs.dose_total_kg'));

        // Agronomist validates formula -> subsequent calculation returns validated: true
        $this->actingAs($agronomist, 'sanctum')
            ->postJson("/api/v1/admin/formulas/{$formula->public_id}/validate")
            ->assertOk()
            ->assertJsonPath('status', 'validated');

        $validatedRun = $this->actingAs($farmer, 'sanctum')
            ->postJson("/api/v1/plots/{$plot->public_id}/calculations/dolomite")
            ->assertCreated();

        $this->assertTrue($validatedRun->json('outputs.validated'));
    }

    public function test_iot_batch_idempotency_quality_and_alert_hysteresis(): void
    {
        $this->seedRoles();

        $farmer = User::create(['name' => 'Petani C', 'email' => 'c@test.com', 'password' => Hash::make('secret123')]);
        $farmer->assignRole('client');

        $plot = LandPlot::create([
            'user_id' => $farmer->id,
            'plot_name' => 'Blok IoT Batch',
            'area_hectares' => 1.0,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
            'soil_type' => 'loam',
            'active_mode' => 'iot',
        ]);

        // Register device -> token returned once
        $reg = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plot->public_id}/devices", [
            'device_code' => 'DEV-HYST-01',
            'connectivity' => 'lora',
        ])->assertCreated();

        $rawToken = $reg->json('device_token');
        $this->assertNotEmpty($rawToken);

        $t1 = now()->subMinutes(40)->startOfMinute()->toIso8601String();
        $t2 = now()->subMinutes(20)->startOfMinute()->toIso8601String();
        $t3 = now()->subMinutes(5)->startOfMinute()->toIso8601String();

        $payload = [
            'readings' => [
                ['recorded_at' => $t1, 'soil_ph' => 5.1, 'soil_moisture_pct' => 60, 'air_temp_c' => 28, 'wind_speed_kmh' => 10],
                ['recorded_at' => $t2, 'soil_ph' => 5.2, 'soil_moisture_pct' => 60, 'air_temp_c' => 28, 'wind_speed_kmh' => 10],
                ['recorded_at' => $t3, 'soil_ph' => 5.3, 'soil_moisture_pct' => 60, 'air_temp_c' => 28, 'wind_speed_kmh' => 10],
                ['recorded_at' => now()->addHours(2)->toIso8601String(), 'soil_ph' => 6.0], // future -> rejected
                ['recorded_at' => now()->subMinute()->toIso8601String(), 'soil_ph' => 19.0], // out of range -> rejected
            ],
        ];

        $this->withHeader('Authorization', "Bearer {$rawToken}")
            ->postJson('/api/v1/iot/readings', $payload)
            ->assertStatus(202)
            ->assertJsonPath('accepted', 3)
            ->assertJsonPath('duplicates', 0)
            ->assertJsonCount(2, 'rejected');

        // Retry same batch -> 3 duplicates, 0 accepted (idempotent)
        $this->withHeader('Authorization', "Bearer {$rawToken}")
            ->postJson('/api/v1/iot/readings', $payload)
            ->assertStatus(202)
            ->assertJsonPath('accepted', 0)
            ->assertJsonPath('duplicates', 3);

        // 3 consecutive readings < 5.5 opened ph_drop alert & set plot risk to critical
        $this->assertDatabaseHas('alerts', [
            'land_plot_id' => $plot->id,
            'alert_type' => 'ph_drop',
            'state' => 'open',
        ]);
        $this->assertEquals('critical', $plot->fresh()->risk_status);

        // Recovery reading pH >= 5.7 resolves alert & returns plot to optimal
        $this->withHeader('Authorization', "Bearer {$rawToken}")
            ->postJson('/api/v1/iot/readings', [
                'readings' => [
                    ['recorded_at' => now()->toIso8601String(), 'soil_ph' => 5.9, 'soil_moisture_pct' => 60, 'air_temp_c' => 28, 'wind_speed_kmh' => 8],
                ],
            ])->assertStatus(202);

        $this->assertDatabaseHas('alerts', [
            'land_plot_id' => $plot->id,
            'alert_type' => 'ph_drop',
            'state' => 'resolved',
        ]);
        $this->assertEquals('optimal', $plot->fresh()->risk_status);
    }

    public function test_attachment_presign_upload_confirm_and_crop_cycle_calendar(): void
    {
        $this->seedRoles();

        $farmer = User::create(['name' => 'Petani D', 'email' => 'd@test.com', 'password' => Hash::make('secret123')]);
        $farmer->assignRole('client');

        $presign = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/uploads/presign', [
            'kind' => 'leaf_photo',
            'mime_type' => 'image/jpeg',
            'size_bytes' => 1024,
        ])->assertCreated();

        $attId = $presign->json('attachment.public_id');

        $this->actingAs($farmer, 'sanctum')
            ->call('PUT', "/api/v1/uploads/{$attId}/content", [], [], [], ['CONTENT_TYPE' => 'image/jpeg'], 'fake-jpeg-bytes')
            ->assertOk();

        $this->actingAs($farmer, 'sanctum')
            ->postJson("/api/v1/uploads/{$attId}/confirm")
            ->assertOk()
            ->assertJsonPath('public_id', $attId);

        // Crop cycle + calendar
        $crop = Crop::create([
            'name' => 'Jagung Hibrida',
            'min_ph' => 5.5,
            'max_ph' => 6.8,
            'optimal_temp_min' => 21,
            'optimal_temp_max' => 32,
            'preferred_season' => 'Hujan',
            'growth_duration_days' => 100,
        ]);

        $plot = LandPlot::create([
            'user_id' => $farmer->id,
            'plot_name' => 'Blok Kalender',
            'area_hectares' => 1.5,
            'center_lat' => -8.13,
            'center_lng' => 113.22,
            'geojson_polygon' => ['type' => 'Polygon', 'coordinates' => []],
            'soil_type' => 'loam',
            'active_mode' => 'api',
        ]);

        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plot->public_id}/cycles", [
            'crop_id' => $crop->id,
            'planting_date' => '2026-12-15',
        ])->assertCreated()
            ->assertJsonPath('estimated_yield_tons', null)
            ->assertJsonCount(4, 'phases');

        // Second active cycle on same plot rejected (409)
        $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/plots/{$plot->public_id}/cycles", [
            'crop_id' => $crop->id,
            'planting_date' => '2026-12-20',
        ])->assertStatus(409)->assertJsonPath('code', 'active_cycle_exists');
    }

    public function test_audit_logs_are_append_only_enforced_by_database_trigger(): void
    {
        $log = AuditLog::create([
            'action' => 'test.event',
            'entity_type' => 'system',
            'entity_id' => '1',
        ]);

        $this->expectException(\Illuminate\Database\QueryException::class);
        DB::table('audit_logs')->where('id', $log->id)->update(['action' => 'tampered']);
    }
}
