# EcoAgro Hub: ERD (Entity-Relationship Diagram)

> Generated from `schema.prisma` (29 tables, 32 enums). Renders with Mermaid (GitHub, VS Code, mermaid.live). Once `schema.prisma` is your source of truth, keep this diagram in sync with a Prisma ERD generator in CI (verify Prisma 7 compatibility first) or update it by hand in the same PR as the schema change.

## 1. Overview (relationships only)

Notation: `||--o{` required one-to-many; `|o--o{` optional parent.

```mermaid
erDiagram
  companies |o--o{ users : "company"
  users ||--o{ refresh_tokens : "user"
  users ||--o{ partnerships : "farmer"
  companies ||--o{ partnerships : "company"
  users ||--o{ farms : "owner"
  farms ||--o{ plots : "farm"
  partnerships |o--o{ plots : "partnership"
  plots ||--o{ iot_devices : "plot"
  iot_devices ||--o{ device_calibrations : "device"
  users |o--o{ device_calibrations : "performed_by"
  iot_devices ||--o{ sensor_readings : "device"
  plots ||--o{ manual_measurements : "plot"
  users ||--o{ manual_measurements : "measured_by"
  plots ||--o{ weather_snapshots : "plot"
  crops ||--o{ crop_season_fits : "crop"
  users |o--o{ formula_versions : "validated_by"
  plots ||--o{ calculation_runs : "plot"
  formula_versions |o--o{ calculation_runs : "formula"
  users |o--o{ calculation_runs : "created_by"
  plots ||--o{ crop_recommendations : "plot"
  crops ||--o{ crop_recommendations : "crop"
  calculation_runs ||--o{ crop_recommendations : "run"
  plots ||--o{ action_tasks : "plot"
  calculation_runs |o--o{ action_tasks : "run"
  users |o--o{ action_tasks : "created_by"
  users |o--o{ action_tasks : "validated_by"
  plots ||--o{ alerts : "plot"
  iot_devices |o--o{ alerts : "device"
  users |o--o{ alerts : "acknowledged_by"
  users ||--o{ attachments : "owner"
  plots ||--o{ consultations : "plot"
  users ||--o{ consultations : "client"
  users |o--o{ consultations : "agronomist"
  consultations ||--o{ consultation_messages : "consultation"
  users ||--o{ consultation_messages : "sender"
  attachments |o--o{ consultation_messages : "attachment"
  plots ||--o{ field_visits : "plot"
  consultations |o--o{ field_visits : "consultation"
  users ||--o{ field_visits : "requested_by"
  users |o--o{ field_visits : "assigned_officer"
  plots ||--o{ crop_cycles : "plot"
  crops ||--o{ crop_cycles : "crop"
  crop_cycles ||--o{ cycle_phase_plans : "cycle"
  crop_cycles ||--o{ logistics_jobs : "cycle"
  companies ||--o{ logistics_jobs : "company"
  users ||--o{ notifications : "user"
  users ||--o{ notification_preferences : "user"
  users |o--o{ audit_logs : "actor"
```

## 2. Identity & Land

```mermaid
erDiagram
  companies {
    bigint id PK
    string public_id UK
    string name
    string address "nullable"
    string contact_phone "nullable"
    string_array region_coverage
    boolean is_verified
    boolean is_active
    timestamp created_at
    timestamp updated_at
    timestamp deleted_at "nullable"
  }
  users {
    bigint id PK
    string public_id UK
    bigint company_id FK "nullable"
    string name
    string email UK
    string password_hash
    string phone "nullable"
    enum_UserRole role
    string avatar_url "nullable"
    boolean is_active
    timestamp last_login_at "nullable"
    timestamp created_at
    timestamp updated_at
    timestamp deleted_at "nullable"
  }
  refresh_tokens {
    bigint id PK
    bigint user_id FK
    string token_hash UK
    string family_id
    string user_agent "nullable"
    string ip "nullable"
    timestamp expires_at
    timestamp revoked_at "nullable"
    timestamp created_at
  }
  partnerships {
    bigint id PK
    bigint farmer_id FK
    bigint company_id FK
    enum_PartnershipStatus status
    boolean data_sharing_consent
    timestamp consent_granted_at "nullable"
    timestamp consent_revoked_at "nullable"
    timestamp started_at "nullable"
    timestamp ended_at "nullable"
    timestamp created_at
    timestamp updated_at
  }
  farms {
    bigint id PK
    string public_id UK
    bigint owner_id FK
    string name
    string address "nullable"
    string region_code "nullable"
    string timezone
    timestamp created_at
    timestamp updated_at
    timestamp deleted_at "nullable"
  }
  plots {
    bigint id PK
    string public_id UK
    bigint farm_id FK
    bigint partnership_id FK "nullable"
    string name
    json geojson
    geometry geom "nullable"
    geometry centroid "nullable"
    decimal area_ha
    string bmkg_adm4_code "nullable"
    enum_SoilType soil_type
    decimal target_ph
    enum_DataMode active_mode
    enum_RiskStatus risk_status
    timestamp created_at
    timestamp updated_at
    timestamp deleted_at "nullable"
  }
  audit_logs {
    bigint id PK
    bigint actor_id FK "nullable"
    string action
    string entity_type
    string entity_id
    json before "nullable"
    json after "nullable"
    string ip "nullable"
    timestamp created_at
  }
  notifications {
    bigint id PK
    bigint user_id FK
    enum_NotifChannel channel
    string type
    string title
    string body "nullable"
    json payload "nullable"
    enum_NotifStatus status
    int attempts
    timestamp sent_at "nullable"
    timestamp read_at "nullable"
    timestamp created_at
  }
  notification_preferences {
    bigint user_id PK, FK
    enum_NotifChannel channel PK
    boolean enabled
    string quiet_from "nullable"
    string quiet_to "nullable"
  }
  companies |o--o{ users : "company"
  users ||--o{ refresh_tokens : "user"
  users ||--o{ partnerships : "farmer"
  companies ||--o{ partnerships : "company"
  users ||--o{ farms : "owner"
  farms ||--o{ plots : "farm"
  partnerships |o--o{ plots : "partnership"
  users ||--o{ notifications : "user"
  users ||--o{ notification_preferences : "user"
  users |o--o{ audit_logs : "actor"
```

## 3. IoT & External Data

```mermaid
erDiagram
  iot_devices {
    bigint id PK
    string public_id UK
    bigint plot_id FK
    string device_code UK
    string token_hash UK
    string token_prefix
    enum_Connectivity connectivity
    enum_DeviceStatus status
    string firmware_version "nullable"
    decimal latitude "nullable"
    decimal longitude "nullable"
    timestamp last_seen_at "nullable"
    timestamp revoked_at "nullable"
    timestamp created_at
    timestamp updated_at
  }
  device_calibrations {
    bigint id PK
    bigint device_id FK
    enum_SensorType sensor
    string method "nullable"
    decimal offset_value "nullable"
    decimal slope_value "nullable"
    bigint performed_by_id FK "nullable"
    timestamp calibrated_at
    timestamp next_due_at "nullable"
    string note "nullable"
  }
  sensor_readings {
    bigint device_id PK, FK
    timestamp recorded_at PK
    decimal soil_ph "nullable"
    decimal rain_ph "nullable"
    decimal soil_moisture_pct "nullable"
    decimal air_temp_c "nullable"
    decimal air_humidity_pct "nullable"
    decimal wind_speed_kmh "nullable"
    int wind_dir_deg "nullable"
    enum_ReadingQuality quality
    timestamp ingested_at
  }
  manual_measurements {
    bigint id PK
    bigint plot_id FK
    bigint measured_by_id FK
    enum_MeasurementMethod method
    decimal soil_ph
    timestamp measured_at
    string lab_reference "nullable"
    string note "nullable"
    timestamp created_at
  }
  weather_snapshots {
    bigint id PK
    bigint plot_id FK
    enum_WeatherSource source
    timestamp valid_at
    timestamp fetched_at
    decimal temperature_c "nullable"
    decimal rainfall_mm "nullable"
    decimal rain_probability_pct "nullable"
    decimal wind_speed_kmh "nullable"
    int wind_dir_deg "nullable"
    decimal solar_radiation_mj "nullable"
    decimal ndvi_index "nullable"
    enum_SeasonPhase season_phase "nullable"
    json raw_payload "nullable"
  }
  integration_runs {
    bigint id PK
    enum_WeatherSource source
    string scope "nullable"
    enum_RunStatus status
    timestamp started_at
    timestamp finished_at "nullable"
    int records
    string error_message "nullable"
  }
  iot_devices ||--o{ device_calibrations : "device"
  iot_devices ||--o{ sensor_readings : "device"
```

## 4. Decision Engine & Alerts

```mermaid
erDiagram
  crops {
    bigint id PK
    string name UK
    decimal min_ph
    decimal max_ph
    decimal temp_min_c "nullable"
    decimal temp_max_c "nullable"
    int growth_duration_days
    string image_url "nullable"
    boolean is_active
    timestamp created_at
    timestamp updated_at
  }
  crop_season_fits {
    bigint crop_id PK, FK
    enum_SeasonPhase season_phase PK
    int fit_pct
  }
  formula_versions {
    bigint id PK
    string code
    int version
    json params
    enum_FormulaStatus status
    string source_ref "nullable"
    bigint validated_by_id FK "nullable"
    timestamp validated_at "nullable"
    timestamp created_at
  }
  calculation_runs {
    bigint id PK
    bigint plot_id FK
    enum_CalcKind kind
    bigint formula_version_id FK "nullable"
    enum_DataSource data_source
    decimal confidence "nullable"
    json inputs
    json outputs
    bigint created_by_id FK "nullable"
    timestamp created_at
  }
  crop_recommendations {
    bigint id PK
    bigint plot_id FK
    bigint crop_id FK
    bigint run_id FK
    int match_score_pct
    string reasoning "nullable"
    timestamp calculated_at
  }
  action_tasks {
    bigint id PK
    string public_id UK
    bigint plot_id FK
    bigint run_id FK "nullable"
    bigint created_by_id FK "nullable"
    string title
    string condition_detected "nullable"
    string crop_impact "nullable"
    string exact_action
    enum_TaskCategory category
    enum_Priority priority
    enum_TaskStatus status
    decimal dose_kg_per_ha "nullable"
    decimal dose_total_kg "nullable"
    timestamp due_at "nullable"
    bigint validated_by_id FK "nullable"
    timestamp validated_at "nullable"
    timestamp completed_at "nullable"
    timestamp created_at
    timestamp updated_at
  }
  alerts {
    bigint id PK
    string public_id UK
    bigint plot_id FK
    bigint device_id FK "nullable"
    enum_DataMode source_mode
    enum_AlertType alert_type
    enum_Severity severity
    enum_AlertState state
    string dedup_key
    string title
    string description "nullable"
    json metric_snapshot "nullable"
    timestamp opened_at
    bigint acknowledged_by_id FK "nullable"
    timestamp acknowledged_at "nullable"
    timestamp resolved_at "nullable"
  }
  crops ||--o{ crop_season_fits : "crop"
  formula_versions |o--o{ calculation_runs : "formula"
  crops ||--o{ crop_recommendations : "crop"
  calculation_runs ||--o{ crop_recommendations : "run"
  calculation_runs |o--o{ action_tasks : "run"
```

## 5. Collaboration

```mermaid
erDiagram
  consultations {
    bigint id PK
    string public_id UK
    bigint plot_id FK
    bigint client_id FK
    bigint agronomist_id FK "nullable"
    string subject
    enum_ConsultStatus status
    timestamp closed_at "nullable"
    timestamp created_at
    timestamp updated_at
  }
  consultation_messages {
    bigint id PK
    bigint consultation_id FK
    bigint sender_id FK
    string body "nullable"
    bigint attachment_id FK "nullable"
    json sensor_snapshot "nullable"
    timestamp sent_at
    timestamp read_at "nullable"
  }
  attachments {
    bigint id PK
    string public_id UK
    bigint owner_id FK
    enum_FileKind kind
    string storage_key UK
    string mime_type
    int size_bytes
    string checksum_sha256 "nullable"
    timestamp confirmed_at "nullable"
    timestamp created_at
  }
  field_visits {
    bigint id PK
    string public_id UK
    bigint plot_id FK
    bigint consultation_id FK "nullable"
    bigint requested_by_id FK
    bigint assigned_officer_id FK "nullable"
    timestamp proposed_at
    timestamp scheduled_at "nullable"
    string purpose
    string officer_notes "nullable"
    enum_VisitStatus status
    timestamp completed_at "nullable"
    timestamp created_at
    timestamp updated_at
  }
  consultations ||--o{ consultation_messages : "consultation"
  attachments |o--o{ consultation_messages : "attachment"
  consultations |o--o{ field_visits : "consultation"
```

## 6. Season & Logistics

```mermaid
erDiagram
  crop_cycles {
    bigint id PK
    bigint plot_id FK
    bigint crop_id FK
    enum_CycleStatus status
    enum_CyclePhase current_phase
    date planting_date "nullable"
    date estimated_harvest_date "nullable"
    date actual_harvest_date "nullable"
    decimal estimated_yield_tons "nullable"
    decimal actual_yield_tons "nullable"
    enum_OfftakerStatus offtaker_status
    timestamp created_at
    timestamp updated_at
  }
  cycle_phase_plans {
    bigint id PK
    bigint cycle_id FK
    enum_CyclePhase phase
    date planned_start
    date planned_end
    date actual_start "nullable"
    date actual_end "nullable"
  }
  logistics_jobs {
    bigint id PK
    bigint cycle_id FK
    bigint company_id FK
    enum_LogisticsType job_type
    enum_LogisticsStatus status
    timestamp scheduled_at
    decimal quantity "nullable"
    string unit "nullable"
    string note "nullable"
    timestamp created_at
    timestamp updated_at
  }
  crop_cycles ||--o{ cycle_phase_plans : "cycle"
  crop_cycles ||--o{ logistics_jobs : "cycle"
```

## 7. Table dictionary

| Table | Domain | Purpose |
|---|---|---|
| `companies` | Identity & Land | Partner agribusinesses (PT Pertanian) and verification status |
| `users` | Identity & Land | All accounts; role drives access; company_id required for company staff |
| `refresh_tokens` | Identity & Land | Hashed refresh tokens, rotated per family, reuse detection |
| `partnerships` | Identity & Land | Farmer-company link plus data-sharing consent |
| `farms` | Identity & Land | Farmer-owned land (parent of blocks), time zone |
| `plots` | Identity & Land | Land blocks: GeoJSON + PostGIS geometry, auto area, active data mode, risk status |
| `audit_logs` | Identity & Land | Append-only audit trail |
| `notifications` | Identity & Land | Multi-channel notification outbox |
| `notification_preferences` | Identity & Land | Per-user channel preferences and quiet hours |
| `iot_devices` | IoT & External Data | Sensor nodes per block; token stored as hash |
| `device_calibrations` | IoT & External Data | Sensor calibration history |
| `sensor_readings` | IoT & External Data | Sensor time series (hypertable candidate); PK (device_id, recorded_at) makes ingest idempotent |
| `manual_measurements` | IoT & External Data | Manually measured pH (test kit/lab) as ground truth |
| `weather_snapshots` | IoT & External Data | Cached BMKG/NASA forecasts and NDVI per block and valid time |
| `integration_runs` | IoT & External Data | Execution log of external integration jobs |
| `crops` | Decision Engine & Alerts | Crop reference: pH range, temperature, duration |
| `crop_season_fits` | Decision Engine & Alerts | Season fit per crop and season phase |
| `formula_versions` | Decision Engine & Alerts | Versioned formula parameters with agronomist validation status |
| `calculation_runs` | Decision Engine & Alerts | Trace of every calculation: inputs, outputs, formula version, data source, confidence |
| `crop_recommendations` | Decision Engine & Alerts | Crop scores per calculation run |
| `action_tasks` | Decision Engine & Alerts | Structured daily tasks (dose, priority, validation) |
| `alerts` | Decision Engine & Alerts | Alerts with dedup and open/acknowledged/resolved lifecycle |
| `consultations` | Collaboration | Farmer-agronomist conversation per block |
| `consultation_messages` | Collaboration | Messages, attachments, sensor snapshots |
| `attachments` | Collaboration | File metadata for object storage |
| `field_visits` | Collaboration | Field officer visit requests and schedule |
| `crop_cycles` | Season & Logistics | Active crop cycle per block, harvest estimate |
| `cycle_phase_plans` | Season & Logistics | Phase plan (tillage to harvest) for the calendar |
| `logistics_jobs` | Season & Logistics | Lime/fertilizer/harvest fleet jobs run by the company |

## 8. Design decisions

1. **Dual IDs:** internal `id` BigInt (fast joins) and `public_id` UUID for the API. Internal IDs never leave the API.
2. **Geometry:** the app writes `plots.geojson` (a Polygon geometry). A DB trigger derives `geom`, `centroid` and `area_ha` (geography, hectares). Prisma never writes the geometry columns.
3. **Tenancy via partnerships:** a company may see a block only if `plots.partnership_id` is active AND `data_sharing_consent = true`. Enforce this in the data layer (see PRD module M2).
4. **Dual-mode:** `plots.active_mode` is the user's choice. The effective mode (after fallback) is computed at read time and recorded in `calculation_runs.data_source`.
5. **Calculation trace:** every dose/recommendation is stored in `calculation_runs` with `formula_version_id`, so old numbers stay auditable when formulas change.
6. **Validated references:** `formula_versions.status` (draft/validated) ensures a dose is only "official" when its formula is agronomist-validated.
7. **Time series:** `sensor_readings` uses the composite PK `(device_id, recorded_at)` for idempotent ingest and hypertable readiness.
8. **Soft delete:** `deleted_at` on `companies`, `users`, `farms`, `plots`. Every query must filter it; use the Prisma Client extension (see documentation.md).
9. **Outbox:** `notifications` is the outbox; a worker sends and updates status.
10. **DB-level rules** (partial uniques, CHECKs, triggers) live in `extras.sql`.

## 9. Changes vs. the original ERD

| Change | Reason |
|---|---|
| `farms` split from `plots` | The design shows Blocks A-D inside one farm |
| `partnerships` + consent replace a single `company_id` | A farmer can partner with several companies; data consent is mandatory |
| `manual_measurements` | Realistic bridge when sensors are absent or unreliable |
| `formula_versions`, `calculation_runs` | Dose traceability and agronomist validation |
| `device_calibrations`, `sensor_readings.quality` | Quality of low-cost sensor data |
| `crop_season_fits` | Season fit per phase instead of one number |
| `token_hash`, `refresh_tokens` (family) | No raw tokens stored; reuse detection |
| `attachments`, `consultation_messages.sensor_snapshot` | Safe uploads and sensor evidence the client cannot forge |
| `crop_cycles`, `cycle_phase_plans`, `logistics_jobs` | Season calendar, harvest estimate, company logistics |
| `notifications`, `notification_preferences`, `audit_logs`, `integration_runs` | Notifications, compliance, integration observability |