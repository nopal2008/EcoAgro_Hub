<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Mitra PT Pertanian
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->text('address')->nullable();
            $table->string('contact_phone', 30)->nullable();
            $table->string('region_coverage')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 2. Tambah kolom mitra & kontak pada tabel users bawaan
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('company_id')->nullable()->after('id')->constrained()->nullOnDelete();
            $table->string('phone', 30)->nullable()->after('email');
            $table->string('avatar_url')->nullable()->after('phone');
        });

        // 3. Blok Lahan (GeoJSON disimpan di JSON + titik pusat untuk query jarak MySQL)
        Schema::create('land_plots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('company_id')->nullable()->constrained()->nullOnDelete();
            $table->string('plot_name');
            $table->string('region_code', 50)->nullable(); // Kode wilayah BMKG
            $table->decimal('area_hectares', 10, 4)->default(0);
            $table->decimal('center_lat', 10, 7);
            $table->decimal('center_lng', 10, 7);
            $table->json('geojson_polygon');
            $table->enum('active_mode', ['api', 'iot'])->default('api');
            $table->string('soil_type', 50)->default('lempung');
            $table->enum('risk_status', ['optimal', 'warning', 'critical'])->default('optimal');
            $table->timestamps();

            $table->index(['center_lat', 'center_lng']);
        });

        // 4. Perangkat Node IoT
        Schema::create('iot_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->string('device_code')->unique();
            $table->string('api_token', 80)->unique();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->enum('status', ['online', 'offline', 'maintenance'])->default('offline');
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
        });

        // 5. Data Pembacaan Sensor Real-Time
        Schema::create('sensor_readings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('iot_device_id')->constrained()->cascadeOnDelete();
            $table->decimal('soil_ph', 4, 2)->nullable();
            $table->decimal('air_rain_ph', 4, 2)->nullable();
            $table->decimal('soil_moisture_pct', 5, 2)->nullable();
            $table->decimal('air_temp_c', 5, 2)->nullable();
            $table->decimal('air_humidity_pct', 5, 2)->nullable();
            $table->decimal('wind_speed_kmh', 5, 2)->nullable();
            $table->decimal('wind_bearing_deg', 5, 2)->nullable(); // 0-360 derajat
            $table->string('wind_direction', 10)->nullable();      // N, NE, E, dst
            $table->timestamp('recorded_at')->useCurrent();

            $table->index(['iot_device_id', 'recorded_at']);
        });

        // 6. Snapshot Data API Eksternal (BMKG, NASA POWER, Copernicus)
        Schema::create('weather_api_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->string('source', 30); // BMKG, NASA_POWER, COPERNICUS
            $table->decimal('temperature_c', 5, 2)->nullable();
            $table->decimal('rainfall_mm', 6, 2)->nullable();
            $table->decimal('rain_probability_pct', 5, 2)->nullable();
            $table->decimal('wind_speed_kmh', 5, 2)->nullable();
            $table->decimal('wind_bearing_deg', 5, 2)->nullable();
            $table->string('wind_direction', 10)->nullable();
            $table->decimal('solar_radiation', 8, 2)->nullable();
            $table->decimal('ndvi_index', 4, 3)->nullable();
            $table->string('season_phase', 30)->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamp('fetched_at')->useCurrent();

            $table->index(['land_plot_id', 'fetched_at']);
        });

        // 7. Peringatan Dini (Alerts)
        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->enum('source_mode', ['api', 'iot', 'ai_gis'])->default('iot');
            $table->enum('alert_type', ['ph_drop', 'high_wind', 'heavy_rain', 'pest_risk', 'spore_drift', 'device_offline']);
            $table->enum('severity', ['low', 'medium', 'high', 'critical'])->default('medium');
            $table->string('title');
            $table->text('description');
            $table->boolean('is_resolved')->default(false);
            $table->timestamps();
        });

        // 8. Master Referensi Tanaman
        Schema::create('crops', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->decimal('min_ph', 4, 2);
            $table->decimal('max_ph', 4, 2);
            $table->decimal('optimal_temp_min', 4, 1);
            $table->decimal('optimal_temp_max', 4, 1);
            $table->string('preferred_season', 30);
            $table->integer('growth_duration_days');
            $table->decimal('dolomite_factor', 6, 2)->default(2000.00); // kg/ha per +1.0 pH
            $table->string('image_url')->nullable();
            $table->timestamps();
        });

        // 9. Hasil Rekomendasi Tanaman
        Schema::create('crop_recommendations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('crop_id')->constrained()->cascadeOnDelete();
            $table->decimal('match_score_pct', 5, 2);
            $table->text('reasoning_summary')->nullable();
            $table->timestamp('calculated_at')->useCurrent();
        });

        // 10. Panduan Aksi Harian (Action Checklist)
        Schema::create('action_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title');
            $table->text('condition_detected');
            $table->text('crop_impact');
            $table->text('exact_action');
            $table->enum('priority', ['low', 'medium', 'high'])->default('medium');
            $table->enum('category', ['soil_treatment', 'spray_window', 'irrigation', 'drainage', 'pest_control']);
            $table->enum('status', ['pending', 'in_progress', 'completed'])->default('pending');
            $table->timestamp('due_at')->nullable();
            $table->timestamps();
        });

        // 11. Kalender Musiman & Estimasi Panen (Off-taker)
        Schema::create('seasonal_calendars', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('crop_id')->constrained()->cascadeOnDelete();
            $table->enum('current_phase', ['olah_tanah', 'penanaman', 'perawatan', 'panen'])->default('olah_tanah');
            $table->date('planting_date');
            $table->date('estimated_harvest_date');
            $table->decimal('estimated_yield_tons', 8, 2)->nullable();
            $table->enum('offtaker_status', ['planned', 'confirmed', 'harvested'])->default('planned');
            $table->timestamps();
        });

        // 12. Konsultasi & Chat Agronomis + Pra-Diagnosa AI
        Schema::create('consultations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('client_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('agronomist_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('subject');
            $table->enum('status', ['open', 'resolved'])->default('open');
            $table->timestamps();
        });

        Schema::create('consultation_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('consultation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->text('message');
            $table->string('attachment_image_url')->nullable();
            $table->json('attached_sensor_snapshot')->nullable();
            $table->json('ai_diagnosis_payload')->nullable();
            $table->boolean('is_agronomist_validated')->default(false);
            $table->timestamps();
        });

        // 13. Jadwal Kunjungan Petugas Lapangan PT Pertanian
        Schema::create('field_visits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('land_plot_id')->constrained()->cascadeOnDelete();
            $table->foreignId('requested_by')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_officer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('scheduled_at')->nullable();
            $table->text('purpose');
            $table->text('officer_notes')->nullable();
            $table->enum('status', ['requested', 'scheduled', 'completed', 'cancelled'])->default('requested');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('field_visits');
        Schema::dropIfExists('consultation_messages');
        Schema::dropIfExists('consultations');
        Schema::dropIfExists('seasonal_calendars');
        Schema::dropIfExists('action_tasks');
        Schema::dropIfExists('crop_recommendations');
        Schema::dropIfExists('crops');
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('weather_api_snapshots');
        Schema::dropIfExists('sensor_readings');
        Schema::dropIfExists('iot_devices');
        Schema::dropIfExists('land_plots');

        Schema::table('users', function (Blueprint $table) {
            $table->dropForeign(['company_id']);
            $table->dropColumn(['company_id', 'phone', 'avatar_url']);
        });

        Schema::dropIfExists('companies');
    }
};