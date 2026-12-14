<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        // 1. Upgrade companies: public_id, is_verified, deleted_at
        Schema::table('companies', function (Blueprint $table) {
            if (! Schema::hasColumn('companies', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('companies', 'is_verified')) {
                $table->boolean('is_verified')->default(false)->after('region_coverage');
            }
            if (! Schema::hasColumn('companies', 'deleted_at')) {
                $table->softDeletes();
            }
        });

        // 2. Upgrade users: public_id, is_active, last_login_at, deleted_at
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('users', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('avatar_url');
            }
            if (! Schema::hasColumn('users', 'last_login_at')) {
                $table->timestamp('last_login_at')->nullable()->after('is_active');
            }
            if (! Schema::hasColumn('users', 'deleted_at')) {
                $table->softDeletes();
            }
        });

        // 3. Refresh tokens (hashed, rotated per family_id, reuse detection)
        Schema::create('refresh_tokens', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('token_hash', 64)->unique();
            $table->uuid('family_id')->index();
            $table->string('user_agent')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'revoked_at']);
        });

        // 4. Partnerships & Data Sharing Consent
        Schema::create('partnerships', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('farmer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->enum('status', ['pending', 'active', 'ended', 'rejected'])->default('pending');
            $table->boolean('data_sharing_consent')->default(false);
            $table->timestamp('consent_granted_at')->nullable();
            $table->timestamp('consent_revoked_at')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            $table->index(['company_id', 'status']);
            $table->index(['farmer_id', 'status']);
        });

        // 5. Farms (parent of land_plots)
        Schema::create('farms', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->text('address')->nullable();
            $table->string('region_code', 50)->nullable();
            $table->string('timezone', 64)->default('Asia/Jakarta');
            $table->timestamps();
            $table->softDeletes();

            $table->index('owner_id');
        });

        // 6. Upgrade land_plots: public_id, farm_id, partnership_id, target_ph, bmkg_adm4_code, deleted_at
        Schema::table('land_plots', function (Blueprint $table) {
            if (! Schema::hasColumn('land_plots', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('land_plots', 'farm_id')) {
                $table->foreignId('farm_id')->nullable()->after('user_id')->constrained('farms')->nullOnDelete();
            }
            if (! Schema::hasColumn('land_plots', 'partnership_id')) {
                $table->foreignId('partnership_id')->nullable()->after('company_id')->constrained('partnerships')->nullOnDelete();
            }
            if (! Schema::hasColumn('land_plots', 'bmkg_adm4_code')) {
                $table->string('bmkg_adm4_code', 50)->nullable()->after('region_code')->index();
            }
            if (! Schema::hasColumn('land_plots', 'target_ph')) {
                $table->decimal('target_ph', 4, 2)->default(6.40)->after('soil_type');
            }
            if (! Schema::hasColumn('land_plots', 'deleted_at')) {
                $table->softDeletes();
            }
        });

        // 7. Upgrade iot_devices: public_id, token_hash, token_prefix, connectivity, firmware_version, revoked_at
        Schema::table('iot_devices', function (Blueprint $table) {
            if (! Schema::hasColumn('iot_devices', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('iot_devices', 'token_hash')) {
                $table->string('token_hash', 64)->nullable()->unique()->after('api_token');
            }
            if (! Schema::hasColumn('iot_devices', 'token_prefix')) {
                $table->string('token_prefix', 24)->nullable()->after('token_hash');
            }
            if (! Schema::hasColumn('iot_devices', 'connectivity')) {
                $table->string('connectivity', 20)->default('wifi')->after('token_prefix');
            }
            if (! Schema::hasColumn('iot_devices', 'firmware_version')) {
                $table->string('firmware_version', 50)->nullable()->after('status');
            }
            if (! Schema::hasColumn('iot_devices', 'revoked_at')) {
                $table->timestamp('revoked_at')->nullable()->after('last_seen_at');
            }
        });

        // 8. Device calibrations
        Schema::create('device_calibrations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('iot_device_id')->constrained()->cascadeOnDelete();
            $table->enum('sensor', ['soil_ph', 'rain_ph', 'soil_moisture', 'air_temp', 'humidity', 'wind']);
            $table->string('method')->nullable();
            $table->decimal('offset_value', 8, 4)->nullable();
            $table->decimal('slope_value', 8, 4)->nullable();
            $table->foreignId('performed_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('calibrated_at');
            $table->timestamp('next_due_at')->nullable();
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index(['iot_device_id', 'sensor', 'calibrated_at'], 'dev_cal_dev_sensor_time_ix');
        });

        // 9. Upgrade sensor_readings: quality, ingested_at, unique (iot_device_id, recorded_at)
        Schema::table('sensor_readings', function (Blueprint $table) {
            if (! Schema::hasColumn('sensor_readings', 'quality')) {
                $table->string('quality', 20)->default('ok')->after('wind_direction');
            }
            if (! Schema::hasColumn('sensor_readings', 'ingested_at')) {
                $table->timestamp('ingested_at')->nullable()->after('recorded_at');
            }
            $table->unique(['iot_device_id', 'recorded_at'], 'sensor_readings_device_recorded_uq');
        });

        // 10. Manual soil pH measurements
        Schema::create('manual_measurements', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('measured_by_id')->constrained('users')->cascadeOnDelete();
            $table->enum('method', ['test_kit', 'lab', 'handheld_meter']);
            $table->decimal('soil_ph', 4, 2);
            $table->timestamp('measured_at');
            $table->string('lab_reference')->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['land_plot_id', 'measured_at']);
        });

        // 11. Upgrade weather_api_snapshots: valid_at
        Schema::table('weather_api_snapshots', function (Blueprint $table) {
            if (! Schema::hasColumn('weather_api_snapshots', 'valid_at')) {
                $table->timestamp('valid_at')->nullable()->after('source')->index();
            }
        });

        // 12. Integration runs (observability for BMKG/NASA/Open-Meteo/Copernicus)
        Schema::create('integration_runs', function (Blueprint $table) {
            $table->id();
            $table->string('source', 30);
            $table->string('scope')->nullable();
            $table->enum('status', ['success', 'failed', 'partial'])->default('success');
            $table->timestamp('started_at')->useCurrent();
            $table->timestamp('finished_at')->nullable();
            $table->unsignedInteger('records')->default(0);
            $table->text('error_message')->nullable();

            $table->index(['source', 'started_at']);
        });

        // 13. Crop season fits
        Schema::create('crop_season_fits', function (Blueprint $table) {
            $table->foreignId('crop_id')->constrained()->cascadeOnDelete();
            $table->enum('season_phase', ['dry', 'transition', 'wet']);
            $table->unsignedTinyInteger('fit_pct');

            $table->primary(['crop_id', 'season_phase']);
        });

        // 14. Formula versions (agronomist-validated parameters)
        Schema::create('formula_versions', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->string('code', 64);
            $table->unsignedInteger('version');
            $table->json('params');
            $table->enum('status', ['draft', 'validated', 'retired'])->default('draft');
            $table->string('source_ref')->nullable();
            $table->foreignId('validated_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('validated_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['code', 'version']);
            $table->index(['code', 'status']);
        });

        // 15. Calculation runs (traceability of every agronomy calculation)
        Schema::create('calculation_runs', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->enum('kind', ['dolomite', 'spray_window', 'crop_match', 'water_balance', 'pest_risk', 'harvest_projection']);
            $table->foreignId('formula_version_id')->nullable()->constrained('formula_versions')->nullOnDelete();
            $table->enum('data_source', ['api', 'iot', 'manual']);
            $table->decimal('confidence', 3, 2)->nullable();
            $table->json('inputs');
            $table->json('outputs');
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['land_plot_id', 'kind', 'created_at'], 'calc_runs_plot_kind_time_ix');
        });

        // 16. Upgrade crop_recommendations: run_id
        Schema::table('crop_recommendations', function (Blueprint $table) {
            if (! Schema::hasColumn('crop_recommendations', 'run_id')) {
                $table->foreignId('run_id')->nullable()->after('crop_id')->constrained('calculation_runs')->nullOnDelete();
            }
        });

        // 17. Upgrade action_tasks: public_id, run_id, dose_kg_per_ha, dose_total_kg, validated_by_id, validated_at, completed_at
        Schema::table('action_tasks', function (Blueprint $table) {
            if (! Schema::hasColumn('action_tasks', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('action_tasks', 'run_id')) {
                $table->foreignId('run_id')->nullable()->after('land_plot_id')->constrained('calculation_runs')->nullOnDelete();
            }
            if (! Schema::hasColumn('action_tasks', 'dose_kg_per_ha')) {
                $table->decimal('dose_kg_per_ha', 10, 2)->nullable()->after('status');
            }
            if (! Schema::hasColumn('action_tasks', 'dose_total_kg')) {
                $table->decimal('dose_total_kg', 10, 2)->nullable()->after('dose_kg_per_ha');
            }
            if (! Schema::hasColumn('action_tasks', 'validated_by_id')) {
                $table->foreignId('validated_by_id')->nullable()->after('due_at')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('action_tasks', 'validated_at')) {
                $table->timestamp('validated_at')->nullable()->after('validated_by_id');
            }
            if (! Schema::hasColumn('action_tasks', 'completed_at')) {
                $table->timestamp('completed_at')->nullable()->after('validated_at');
            }
        });

        // 18. Upgrade alerts: public_id, iot_device_id, state, dedup_key, metric_snapshot, opened_at, acknowledged_by_id, acknowledged_at, resolved_at
        Schema::table('alerts', function (Blueprint $table) {
            if (! Schema::hasColumn('alerts', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('alerts', 'iot_device_id')) {
                $table->foreignId('iot_device_id')->nullable()->after('land_plot_id')->constrained('iot_devices')->nullOnDelete();
            }
            if (! Schema::hasColumn('alerts', 'state')) {
                $table->string('state', 20)->default('open')->after('severity');
            }
            if (! Schema::hasColumn('alerts', 'dedup_key')) {
                $table->string('dedup_key', 100)->nullable()->after('state')->index();
            }
            if (! Schema::hasColumn('alerts', 'metric_snapshot')) {
                $table->json('metric_snapshot')->nullable()->after('description');
            }
            if (! Schema::hasColumn('alerts', 'opened_at')) {
                $table->timestamp('opened_at')->nullable()->after('metric_snapshot');
            }
            if (! Schema::hasColumn('alerts', 'acknowledged_by_id')) {
                $table->foreignId('acknowledged_by_id')->nullable()->after('opened_at')->constrained('users')->nullOnDelete();
            }
            if (! Schema::hasColumn('alerts', 'acknowledged_at')) {
                $table->timestamp('acknowledged_at')->nullable()->after('acknowledged_by_id');
            }
            if (! Schema::hasColumn('alerts', 'resolved_at')) {
                $table->timestamp('resolved_at')->nullable()->after('acknowledged_at');
            }
        });

        // 19. Attachments (presigned/signed upload + confirmation)
        Schema::create('attachments', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->enum('kind', ['leaf_photo', 'attachment', 'report'])->default('attachment');
            $table->string('storage_key')->unique();
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size_bytes');
            $table->string('checksum_sha256', 64)->nullable();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index('owner_id');
        });

        // 20. Upgrade consultations & consultation_messages
        Schema::table('consultations', function (Blueprint $table) {
            if (! Schema::hasColumn('consultations', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('consultations', 'closed_at')) {
                $table->timestamp('closed_at')->nullable()->after('status');
            }
        });

        Schema::table('consultation_messages', function (Blueprint $table) {
            if (! Schema::hasColumn('consultation_messages', 'attachment_id')) {
                $table->foreignId('attachment_id')->nullable()->after('attachment_image_url')->constrained('attachments')->nullOnDelete();
            }
            if (! Schema::hasColumn('consultation_messages', 'read_at')) {
                $table->timestamp('read_at')->nullable()->after('is_agronomist_validated');
            }
        });

        // 21. Upgrade field_visits
        Schema::table('field_visits', function (Blueprint $table) {
            if (! Schema::hasColumn('field_visits', 'public_id')) {
                $table->uuid('public_id')->nullable()->unique()->after('id');
            }
            if (! Schema::hasColumn('field_visits', 'consultation_id')) {
                $table->foreignId('consultation_id')->nullable()->after('land_plot_id')->constrained('consultations')->nullOnDelete();
            }
            if (! Schema::hasColumn('field_visits', 'proposed_at')) {
                $table->timestamp('proposed_at')->nullable()->after('assigned_officer_id');
            }
            if (! Schema::hasColumn('field_visits', 'completed_at')) {
                $table->timestamp('completed_at')->nullable()->after('status');
            }
        });

        // 22. Crop cycles, cycle_phase_plans, logistics_jobs
        Schema::create('crop_cycles', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('crop_id')->constrained()->cascadeOnDelete();
            $table->enum('status', ['active', 'closed'])->default('active');
            $table->enum('current_phase', ['tillage', 'planting', 'maintenance', 'harvest'])->default('tillage');
            $table->date('planting_date')->nullable();
            $table->date('estimated_harvest_date')->nullable();
            $table->date('actual_harvest_date')->nullable();
            $table->decimal('estimated_yield_tons', 10, 2)->nullable();
            $table->decimal('actual_yield_tons', 10, 2)->nullable();
            $table->enum('offtaker_status', ['planned', 'confirmed', 'harvested'])->default('planned');
            $table->timestamps();

            $table->index(['land_plot_id', 'status']);
        });

        Schema::create('cycle_phase_plans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('crop_cycle_id')->constrained()->cascadeOnDelete();
            $table->enum('phase', ['tillage', 'planting', 'maintenance', 'harvest']);
            $table->date('planned_start');
            $table->date('planned_end');
            $table->date('actual_start')->nullable();
            $table->date('actual_end')->nullable();

            $table->unique(['crop_cycle_id', 'phase']);
        });

        Schema::create('logistics_jobs', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('crop_cycle_id')->constrained()->cascadeOnDelete();
            $table->foreignId('company_id')->constrained()->cascadeOnDelete();
            $table->enum('job_type', ['lime_delivery', 'fertilizer_delivery', 'harvest_pickup']);
            $table->enum('status', ['planned', 'in_transit', 'done', 'cancelled'])->default('planned');
            $table->timestamp('scheduled_at');
            $table->decimal('quantity', 10, 2)->nullable();
            $table->string('unit', 30)->nullable();
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index(['company_id', 'status', 'scheduled_at'], 'logistics_company_status_time_ix');
        });

        // 23. Notifications outbox & preferences
        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->enum('channel', ['in_app', 'push', 'whatsapp', 'sms'])->default('in_app');
            $table->string('type', 64);
            $table->string('title');
            $table->text('body')->nullable();
            $table->json('payload')->nullable();
            $table->enum('status', ['queued', 'sent', 'failed', 'read'])->default('queued');
            $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['user_id', 'status']);
            $table->index(['status', 'created_at']);
        });

        Schema::create('notification_preferences', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->enum('channel', ['in_app', 'push', 'whatsapp', 'sms']);
            $table->boolean('enabled')->default(true);
            $table->string('quiet_from', 5)->nullable();
            $table->string('quiet_to', 5)->nullable();

            $table->primary(['user_id', 'channel']);
        });

        // 24. Audit logs (append-only, protected by DB trigger)
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 100);
            $table->string('entity_type', 64);
            $table->string('entity_id', 64);
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->string('ip', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->index(['entity_type', 'entity_id']);
            $table->index(['actor_id', 'created_at']);
        });

        // Backfill public_id on existing rows
        foreach (['companies', 'users', 'land_plots', 'iot_devices', 'action_tasks', 'alerts', 'consultations', 'field_visits'] as $tableName) {
            $rows = DB::table($tableName)->whereNull('public_id')->get(['id']);
            foreach ($rows as $row) {
                DB::table($tableName)->where('id', $row->id)->update(['public_id' => (string) Str::uuid()]);
            }
        }

        // Backfill token_hash & token_prefix for existing iot_devices
        $devices = DB::table('iot_devices')->whereNull('token_hash')->get(['id', 'api_token']);
        foreach ($devices as $device) {
            if ($device->api_token) {
                DB::table('iot_devices')->where('id', $device->id)->update([
                    'token_hash' => hash('sha256', $device->api_token),
                    'token_prefix' => substr($device->api_token, 0, 12),
                ]);
            }
        }

        // Append-only triggers on audit_logs (works on both MySQL 8 and SQLite!)
        if ($driver === 'mysql') {
            DB::unprepared("
                CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs
                FOR EACH ROW
                BEGIN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
                END
            ");
            DB::unprepared("
                CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs
                FOR EACH ROW
                BEGIN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
                END
            ");
        } elseif ($driver === 'sqlite') {
            DB::unprepared("
                CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE ON audit_logs
                BEGIN
                    SELECT RAISE(ABORT, 'audit_logs is append-only');
                END;
            ");
            DB::unprepared("
                CREATE TRIGGER trg_audit_logs_no_delete BEFORE DELETE ON audit_logs
                BEGIN
                    SELECT RAISE(ABORT, 'audit_logs is append-only');
                END;
            ");
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();
        if (in_array($driver, ['mysql', 'sqlite'], true)) {
            DB::unprepared('DROP TRIGGER IF EXISTS trg_audit_logs_no_update');
            DB::unprepared('DROP TRIGGER IF EXISTS trg_audit_logs_no_delete');
        }

        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('notification_preferences');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('logistics_jobs');
        Schema::dropIfExists('cycle_phase_plans');
        Schema::dropIfExists('crop_cycles');
        Schema::dropIfExists('attachments');
        Schema::dropIfExists('calculation_runs');
        Schema::dropIfExists('formula_versions');
        Schema::dropIfExists('crop_season_fits');
        Schema::dropIfExists('integration_runs');
        Schema::dropIfExists('manual_measurements');
        Schema::dropIfExists('device_calibrations');
        Schema::dropIfExists('farms');
        Schema::dropIfExists('partnerships');
        Schema::dropIfExists('refresh_tokens');
    }
};
