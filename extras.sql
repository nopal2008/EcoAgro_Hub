-- =====================================================================
-- EcoAgro Hub: SQL that Prisma cannot express (PostGIS, partial indexes, CHECKs, time series)
-- HOW TO USE: create an empty migration with `prisma migrate dev --create-only --name db_extras`,
-- then paste this file. Make sure `CREATE EXTENSION postgis` is in the INIT migration (before CREATE TABLE plots).
-- Table/column names follow schema.prisma (snake_case).
-- =====================================================================

-- 0) Extensions (put at the top of the init migration)
-- CREATE EXTENSION IF NOT EXISTS postgis;
-- CREATE EXTENSION IF NOT EXISTS timescaledb;   -- optional, see section 6

-- 1) Plot geometry sync: the app writes `geojson` (Polygon geometry); the DB derives geom, centroid, area_ha
CREATE OR REPLACE FUNCTION plots_sync_geometry() RETURNS trigger AS $$
BEGIN
  NEW.geom := ST_SetSRID(ST_GeomFromGeoJSON(NEW.geojson::text), 4326);
  IF GeometryType(NEW.geom) <> 'POLYGON' OR NOT ST_IsValid(NEW.geom) THEN
    RAISE EXCEPTION 'plot geometry must be a valid Polygon' USING ERRCODE = '22023';
  END IF;
  NEW.centroid := ST_Centroid(NEW.geom);
  NEW.area_ha  := ROUND((ST_Area(NEW.geom::geography) / 10000.0)::numeric, 4);
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_plots_sync_geometry
  BEFORE INSERT OR UPDATE OF geojson ON plots
  FOR EACH ROW EXECUTE FUNCTION plots_sync_geometry();

CREATE INDEX plots_geom_gix     ON plots USING GIST (geom);
CREATE INDEX plots_centroid_gix ON plots USING GIST (centroid);

-- 2) Uniques Prisma cannot express (case-insensitive / partial)
CREATE UNIQUE INDEX users_email_lower_uq    ON users (lower(email)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX partnerships_open_uq    ON partnerships (farmer_id, company_id) WHERE status IN ('pending','active');
CREATE UNIQUE INDEX alerts_open_dedup_uq    ON alerts (plot_id, dedup_key) WHERE state <> 'resolved';
CREATE UNIQUE INDEX crop_cycles_active_uq   ON crop_cycles (plot_id) WHERE status = 'active';
CREATE UNIQUE INDEX iot_devices_plot_code_uq ON iot_devices (plot_id, device_code) WHERE revoked_at IS NULL;

-- 3) CHECK constraints (data integrity at DB level)
ALTER TABLE users ADD CONSTRAINT users_company_role_ck
  CHECK (role IN ('client','super_admin') OR company_id IS NOT NULL);
ALTER TABLE plots ADD CONSTRAINT plots_ph_area_ck
  CHECK (target_ph BETWEEN 3 AND 9 AND area_ha >= 0);
ALTER TABLE partnerships ADD CONSTRAINT partnerships_consent_ck
  CHECK (consent_revoked_at IS NULL OR consent_granted_at IS NULL OR consent_revoked_at >= consent_granted_at);
ALTER TABLE iot_devices ADD CONSTRAINT iot_devices_coord_ck
  CHECK ((latitude IS NULL OR latitude BETWEEN -90 AND 90) AND (longitude IS NULL OR longitude BETWEEN -180 AND 180));
ALTER TABLE sensor_readings ADD CONSTRAINT sensor_readings_range_ck CHECK (
  (soil_ph IS NULL OR soil_ph BETWEEN 0 AND 14) AND (rain_ph IS NULL OR rain_ph BETWEEN 0 AND 14)
  AND (soil_moisture_pct IS NULL OR soil_moisture_pct BETWEEN 0 AND 100)
  AND (air_humidity_pct IS NULL OR air_humidity_pct BETWEEN 0 AND 100)
  AND (wind_speed_kmh IS NULL OR wind_speed_kmh BETWEEN 0 AND 300)
  AND (wind_dir_deg IS NULL OR wind_dir_deg BETWEEN 0 AND 359));
ALTER TABLE manual_measurements ADD CONSTRAINT manual_measurements_ph_ck CHECK (soil_ph BETWEEN 0 AND 14);
ALTER TABLE weather_snapshots ADD CONSTRAINT weather_rain_prob_ck
  CHECK (rain_probability_pct IS NULL OR rain_probability_pct BETWEEN 0 AND 100);
ALTER TABLE crops ADD CONSTRAINT crops_ph_range_ck CHECK (min_ph < max_ph AND min_ph >= 0 AND max_ph <= 14);
ALTER TABLE crop_season_fits ADD CONSTRAINT crop_season_fit_ck CHECK (fit_pct BETWEEN 0 AND 100);
ALTER TABLE crop_recommendations ADD CONSTRAINT crop_rec_score_ck CHECK (match_score_pct BETWEEN 0 AND 100);
ALTER TABLE action_tasks ADD CONSTRAINT action_tasks_dose_ck
  CHECK ((dose_kg_per_ha IS NULL) = (dose_total_kg IS NULL));
ALTER TABLE consultation_messages ADD CONSTRAINT consult_msg_content_ck
  CHECK (body IS NOT NULL OR attachment_id IS NOT NULL OR sensor_snapshot IS NOT NULL);
ALTER TABLE field_visits ADD CONSTRAINT field_visits_schedule_ck
  CHECK (status NOT IN ('scheduled','completed') OR scheduled_at IS NOT NULL);
ALTER TABLE crop_cycles ADD CONSTRAINT crop_cycles_dates_ck
  CHECK (estimated_harvest_date IS NULL OR planting_date IS NULL OR estimated_harvest_date >= planting_date);

-- 4) Extra indexes for the main query patterns
CREATE INDEX sensor_readings_device_time_desc_ix ON sensor_readings (device_id, recorded_at DESC);
CREATE INDEX alerts_open_ix        ON alerts (plot_id, severity) WHERE state <> 'resolved';
CREATE INDEX action_tasks_open_ix  ON action_tasks (plot_id, due_at) WHERE status IN ('pending','in_progress');
CREATE INDEX notifications_queue_ix ON notifications (created_at) WHERE status = 'queued';

-- 5) Safeguard: audit_logs is append-only
CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();

-- 6) OPTIONAL: TimescaleDB for sensor_readings (the composite PK already includes recorded_at).
-- Verify syntax against the installed TimescaleDB version (compression APIs were renamed in newer releases).
-- Important: the Prisma shadow database must also have the timescaledb extension.
-- SELECT create_hypertable('sensor_readings', 'recorded_at', chunk_time_interval => INTERVAL '7 days', migrate_data => TRUE);
-- ALTER TABLE sensor_readings SET (timescaledb.compress, timescaledb.compress_segmentby = 'device_id', timescaledb.compress_orderby = 'recorded_at DESC');
-- SELECT add_compression_policy('sensor_readings', INTERVAL '30 days');
-- SELECT add_retention_policy('sensor_readings', INTERVAL '24 months');
-- CREATE MATERIALIZED VIEW sensor_readings_hourly WITH (timescaledb.continuous) AS
--   SELECT time_bucket('1 hour', recorded_at) AS bucket, device_id,
--          avg(soil_ph) AS soil_ph, avg(soil_moisture_pct) AS soil_moisture_pct, avg(air_temp_c) AS air_temp_c,
--          avg(wind_speed_kmh) AS wind_speed_kmh, max(wind_speed_kmh) AS wind_gust_kmh, count(*) AS samples
--   FROM sensor_readings WHERE quality = 'ok' GROUP BY 1, 2 WITH NO DATA;
-- SELECT add_continuous_aggregate_policy('sensor_readings_hourly', start_offset => INTERVAL '3 days', end_offset => INTERVAL '1 hour', schedule_interval => INTERVAL '30 minutes');
-- Without Timescale: use declarative PostgreSQL partitioning (PARTITION BY RANGE (recorded_at), monthly) + pg_partman.
