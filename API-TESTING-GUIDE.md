# EcoAgro Hub — Panduan Lengkap Testing Semua API

Dokumen ini adalah panduan praktis langkah demi langkah untuk menguji **seluruh endpoint EcoAgro Hub** (Health, M1–M19 Laravel `/api/v1/*`, dan AI-GIS FastAPI port `8001`) menggunakan **Postman** maupun **automated test (PHPUnit)**.

---

## 0. Persiapan Sebelum Testing

### A. Jalankan Layanan
1. **Docker (MySQL 8.4, Redis 7, MinIO):**
   ```powershell
   cd d:\PEMOGRAMAN\LOMBA\ecoagro-hub
   docker compose up -d
   docker compose ps
   ```
2. **Reset & Seed Database MySQL (agar data awal bersih):**
   ```powershell
   cd d:\PEMOGRAMAN\LOMBA\ecoagro-hub\backend-laravel
   php artisan migrate:fresh --seed
   ```
3. **Jalankan Backend Laravel (Port `8000`):**
   ```powershell
   cd d:\PEMOGRAMAN\LOMBA\ecoagro-hub\backend-laravel
   php artisan serve
   ```
4. **Jalankan AI-GIS Service (Port `8001`):**
   ```powershell
   cd d:\PEMOGRAMAN\LOMBA\ecoagro-hub\ai-gis-service
   .\.venv\Scripts\uvicorn main:app --host 127.0.0.1 --port 8001 --reload
   ```

### B. Setup Postman (Paling Cepat)
- Import file **[EcoAgro-Hub.postman_collection.json](./EcoAgro-Hub.postman_collection.json)** ke Postman.
- Header standar untuk semua request JSON:
  - `Accept: application/json`
  - `Content-Type: application/json`
  - `Authorization: Bearer {{token}}` (untuk endpoint yang butuh login)
- **Akun Demo Seeder:**
  | Role | Email | Password |
  |---|---|---|
  | `client` (Petani) | `budi@ecoagro.test` | `password` |
  | `agronomist` | `ahmad@ptpertanian.test` | `password` |
  | `company_admin` | `admin@ptpertanian.test` | `password` |
  | `super_admin` | `superadmin@ecoagro.test` | `password` |

---

## 1. Health & System Check

| # | Test Case | Method & URL | Ekspektasi |
|---|---|---|---|
| 1.1 | Liveness Laravel | `GET http://127.0.0.1:8000/api/healthz` | `200 OK`, `status: "ok"` |
| 1.2 | Readiness MySQL | `GET http://127.0.0.1:8000/api/readyz` | `200 OK`, `status: "ready"`, `database: "ok"` |
| 1.3 | System Check | `GET http://127.0.0.1:8000/api/system-check` | `200 OK` |
| 1.4 | Health AI-GIS | `GET http://127.0.0.1:8001/health` | `200 OK`, `service: "ecoagro-ai-gis"` |

---

## 2. M1 — Authentication, Refresh Rotation & Profile

### 2.1 Register Petani Baru
- **Request:** `POST /api/v1/auth/register`
  ```json
  {
    "name": "Petani Baru",
    "email": "petanibaru@ecoagro.test",
    "phone": "081200001111",
    "password": "password123",
    "password_confirmation": "password123"
  }
  ```
- **Ekspektasi:** `201 Created` → mengembalikan `access_token`, `refresh_token`, dan `user.public_id`.

### 2.2 Login Petani Demo
- **Request:** `POST /api/v1/auth/login`
  ```json
  {
    "email": "budi@ecoagro.test",
    "password": "password"
  }
  ```
- **Ekspektasi:** `200 OK` → simpan `access_token` ke `{{token}}` dan `refresh_token` ke `{{refresh_token}}`.
- **Negative Case:** Kirim password salah → `401 Unauthorized` (`code: "invalid_credentials"`).

### 2.3 Refresh Token Rotation & Reuse Detection (Keamanan)
- **Step 1:** `POST /api/v1/auth/refresh` dengan `{ "refresh_token": "<token_A>" }` → `200 OK`, dapat `<token_B>`.
- **Step 2 (Negative Case):** Kirim ulang `<token_A>` yang sudah dipakai → **`401 Unauthorized` (`code: "refresh_token_reused"`)**.
- **Step 3:** Coba pakai `<token_B>` → **`401 Unauthorized`** (seluruh keluarga token otomatis dicabut demi keamanan).
- *Login ulang setelah test ini agar dapat `{{token}}` baru.*

### 2.4 Profil User (`/me`)
- `GET /api/v1/me` → `200 OK` (profil + `roles` + `notification_preferences`).
- `PATCH /api/v1/me` dengan `{ "phone": "081299887766" }` → `200 OK`.

### 2.5 Undang Staf Perusahaan (Login sebagai `company_admin` / `super_admin`)
- `POST /api/v1/companies/{{company_id}}/staff`
  ```json
  {
    "name": "Agronomis Lapangan",
    "email": "agro2@ptpertanian.test",
    "role": "agronomist",
    "password": "password123"
  }
  ```
- **Ekspektasi:** `201 Created`. Jika dicoba oleh `client` → `403 Forbidden`.

---

## 3. M3 — Farms & Plots (Validasi Poligon GIS)

### 3.1 CRUD Farm (Login sebagai `client`)
- `POST /api/v1/farms`:
  ```json
  {
    "name": "Kebun Uji Postman",
    "address": "Lumajang, Jawa Timur",
    "region_code": "35.08.10.2001",
    "timezone": "Asia/Jakarta"
  }
  ```
  → `201 Created` (simpan `public_id` ke `{{farm_id}}`).
- `GET /api/v1/farms` → `200 OK`.
- `GET /api/v1/farms/{{farm_id}}` → `200 OK`.
- `PATCH /api/v1/farms/{{farm_id}}` dengan `{ "name": "Kebun Uji Updated" }` → `200 OK`.

### 3.2 Buat Blok Lahan (Valid Polygon vs Invalid Polygon)
- **Happy Path:** `POST /api/v1/farms/{{farm_id}}/plots`
  ```json
  {
    "name": "Blok Uji A",
    "soil_type": "loam",
    "target_ph": 6.4,
    "active_mode": "api",
    "geometry": {
      "type": "Polygon",
      "coordinates": [[
        [113.2225, -8.1339],
        [113.2235, -8.1339],
        [113.2235, -8.1331],
        [113.2225, -8.1331],
        [113.2225, -8.1339]
      ]]
    }
  }
  ```
  → `201 Created`, cek `area_hectares > 0`, `center_lat`, `center_lng` dihitung otomatis oleh server. Simpan `public_id` ke `{{plot_id}}`.
- **Negative Case 1 (Ring tidak tertutup):** Ubah titik terakhir agar berbeda dari titik pertama → **`422 Unprocessable Entity` (`code: "invalid_polygon"`)**.
- **Negative Case 2 (Di luar Indonesia):** Ubah koordinat ke `[0.0, 0.0]` → **`422 Unprocessable Entity` (`code: "invalid_polygon"`)**.

### 3.3 List Plots, Bbox GeoJSON & Switch Mode
- `GET /api/v1/plots` → `200 OK` (daftar blok).
- `GET /api/v1/plots?bbox=113.0,-8.5,113.5,-8.0` → `200 OK`, `type: "FeatureCollection"`.
- `GET /api/v1/plots/{{plot_id}}` → `200 OK`.
- `PATCH /api/v1/plots/{{plot_id}}/mode` dengan `{ "mode": "iot" }` → `200 OK`.
- `GET /api/v1/plots/{{plot_id}}/dashboard` → `200 OK` (jika belum ada sensor online, cek `fallback_active: true` dan `fallback_reason: "no_device"`).

---

## 4. M2 — Companies, Partnerships & Tenant Consent Matrix

### 4.1 Alur Kemitraan Lengkap
1. *(Petani)* `GET /api/v1/companies?verified=true` → ambil `company.public_id`.
2. *(Petani)* `POST /api/v1/partnerships` dengan `{ "company_id": "{{company_id}}" }` → `201 Created` (`status: "pending"`, `data_sharing_consent: false`). Simpan `public_id` ke `{{partnership_id}}`.
   - *(Uji duplikat)* Kirim ulang request yang sama → `409 Conflict` (`code: "partnership_exists"`).
3. *(Company Admin / Agronomis)* `PATCH /api/v1/partnerships/{{partnership_id}}` dengan `{ "status": "active" }` → `200 OK`.
4. *(Petani)* `POST /api/v1/plots/{{plot_id}}/partnership` dengan `{ "partnership_id": "{{partnership_id}}" }` → `200 OK`.

### 4.2 Uji Isolasi Tenant & Consent (Sangat Penting!)
1. *(Agronomis)* Akses `GET /api/v1/plots/{{plot_id}}/decision-summary` saat `data_sharing_consent = false` → **WAJIB `404 Not Found`** (terblokir).
2. *(Petani)* Beri izin: `PUT /api/v1/partnerships/{{partnership_id}}/consent` dengan `{ "granted": true }` → `200 OK`.
3. *(Agronomis)* Akses lagi `GET /api/v1/plots/{{plot_id}}/decision-summary` → **`200 OK`** (langsung terbuka).
4. *(Petani)* Cabut izin: `PUT /api/v1/partnerships/{{partnership_id}}/consent` dengan `{ "granted": false }` → `200 OK`.
5. *(Agronomis)* Akses lagi `GET /api/v1/plots/{{plot_id}}/decision-summary` → **WAJIB langsung `404 Not Found`** di request berikutnya.
- *(Kembalikan `granted: true` agar tes Company Portal di bawah berjalan).*

---

## 5. M4 — Crops & Formula Versioning

1. *(Public)* `GET /api/v1/crops` → `200 OK` (berisi Jagung, Kedelai, Kacang Tanah, Cabai Rawit beserta `season_fits`).
2. *(Super Admin)* `POST /api/v1/admin/crops`:
   ```json
   {
     "name": "Padi Inpari 32",
     "min_ph": 5.5,
     "max_ph": 6.5,
     "optimal_temp_min": 22,
     "optimal_temp_max": 32,
     "preferred_season": "Hujan",
     "growth_duration_days": 115,
     "season_fits": { "dry": 55, "transition": 80, "wet": 100 }
   }
   ```
   → `201 Created`.
3. *(Agronomis)* `GET /api/v1/admin/formulas` → `200 OK` (simpan `public_id` formula `dolomite_dose` ke `{{formula_id}}`).
4. *(Agronomis)* `POST /api/v1/admin/formulas` untuk buat draft versi baru → `201 Created` (`status: "draft"`).
5. *(Agronomis)* `POST /api/v1/admin/formulas/{{formula_id}}/validate` → `200 OK` (`status: "validated"`).

---

## 6. M6 & M8 — Agronomy Safety (`409 dose_locked`), Manual pH & Decision Engine

### 6.1 Uji Kunci Dosis (`409 dose_locked`)
- Pada blok baru (`{{plot_id}}`) yang **belum** punya pembacaan IoT dan **belum** punya pengukuran pH manual:
  - `POST /api/v1/plots/{{plot_id}}/calculations/dolomite`
  - **Ekspektasi:** **`409 Conflict`** dengan `code: "dose_locked"` dan `dose_locked: true`.

### 6.2 Buka Kunci dengan Pengukuran Manual pH (M6)
- `POST /api/v1/plots/{{plot_id}}/measurements`:
  ```json
  {
    "method": "test_kit",
    "soil_ph": 5.2,
    "measured_at": "2026-12-14T07:00:00Z",
    "note": "Test kit lapangan"
  }
  ```
  → `201 Created`.
- `GET /api/v1/plots/{{plot_id}}/measurements` → `200 OK`.

### 6.3 Jalankan Semua Kalkulasi Decision Engine (M8)
1. `POST /api/v1/plots/{{plot_id}}/calculations/dolomite` → **`201 Created`** (sekarang terbuka! Cek `outputs.dose_kg_per_ha`, `outputs.dose_total_kg`, `outputs.validated`, `formula_version_id`, `data_source: "manual"`).
2. `POST /api/v1/plots/{{plot_id}}/calculations/spray_window` → **`201 Created`** (cek `outputs.slots` 48 jam per 3 jam & `outputs.best_window`).
3. `POST /api/v1/plots/{{plot_id}}/calculations/crop_match` → **`201 Created`** (skor tanaman berdasarkan `0.7 * phFit + 0.3 * seasonFit`).
4. `POST /api/v1/plots/{{plot_id}}/calculations/water_balance` → **`201 Created`**.
5. `POST /api/v1/plots/{{plot_id}}/calculations/harvest_projection` → **`201 Created`**.
6. `GET /api/v1/plots/{{plot_id}}/decision-summary` → **`200 OK`** (agregasi lengkap untuk halaman Dashboard utama).

---

## 7. M5 & M9 — IoT Devices, Batch Ingestion, Idempotency & Alert Hysteresis

### 7.1 Registrasi Perangkat IoT & Kalibrasi
1. `POST /api/v1/plots/{{plot_id}}/devices`:
   ```json
   {
     "device_code": "IOT-TEST-99",
     "connectivity": "lora",
     "firmware_version": "1.2.0"
   }
   ```
   → `201 Created`. **Simpan `device_token` ke `{{device_token}}`** (hanya tampil sekali!) dan `device.public_id` ke `{{device_id}}`.
2. `GET /api/v1/plots/{{plot_id}}/devices` → `200 OK` (pastikan `token_hash` & `api_token` tidak bocor di response).
3. `POST /api/v1/devices/{{device_id}}/calibrations`:
   ```json
   {
     "sensor": "soil_ph",
     "method": "buffer_4_7",
     "offset_value": 0.04,
     "calibrated_at": "2026-12-13T08:00:00Z"
   }
   ```
   → `201 Created`.

### 7.2 Batch Ingestion, Idempotency & Hysteresis Alert
*(Gunakan header `Authorization: Bearer {{device_token}}`)*
1. **Kirim 3 pembacaan pH rendah (< 5.5) + 1 timestamp masa depan + 1 pH invalid:**
   `POST /api/v1/iot/readings`
   ```json
   {
     "readings": [
       { "recorded_at": "2026-12-14T07:20:00Z", "soil_ph": 5.1, "soil_moisture_pct": 60, "air_temp_c": 28, "wind_speed_kmh": 10 },
       { "recorded_at": "2026-12-14T07:35:00Z", "soil_ph": 5.2, "soil_moisture_pct": 60, "air_temp_c": 28, "wind_speed_kmh": 10 },
       { "recorded_at": "2026-12-14T07:50:00Z", "soil_ph": 5.3, "soil_moisture_pct": 60, "air_temp_c": 28, "wind_speed_kmh": 10 },
       { "recorded_at": "2026-12-15T12:00:00Z", "soil_ph": 6.0 },
       { "recorded_at": "2026-12-14T07:55:00Z", "soil_ph": 19.0 }
     ]
   }
   ```
   *(Sesuaikan `recorded_at` dengan waktu UTC saat Anda mengetes agar berada dalam rentang `now - 7 hari` s.d. `now + 5 menit`.)*
   - **Ekspektasi:** `202 Accepted` → `{ "accepted": 3, "duplicates": 0, "rejected": [2 item] }`.
2. **Kirim ulang payload yang sama persis (uji idempotency):**
   - **Ekspektasi:** `202 Accepted` → `{ "accepted": 0, "duplicates": 3 }`.
3. **Cek Alert Hysteresis (M9):**
   - `GET /api/v1/alerts?state=open` → muncul alert `ph_drop` (`state: "open"`).
   - `POST /api/v1/alerts/{{alert_id}}/acknowledge` → `200 OK` (`state: "acknowledged"`).
   - `POST /api/v1/alerts/{{alert_id}}/resolve` → `200 OK` (`state: "resolved"`).
4. **Cek Readings, Rotasi Token & Cabut Device:**
   - `GET /api/v1/devices/{{device_id}}/readings?bucket=raw` (dan `?bucket=hour`) → `200 OK`.
   - `POST /api/v1/devices/{{device_id}}/rotate-token` → `200 OK` (token lama langsung `401`).
   - `DELETE /api/v1/devices/{{device_id}}` → `200 OK`.

---

## 8. M7 & M16 — Weather, History & CSV Export

1. `POST /api/v1/plots/{{plot_id}}/sync-weather` → `200 OK` (atau `502` jika offline tanpa internet).
2. `GET /api/v1/plots/{{plot_id}}/weather` → `200 OK` (`source`, `fetched_at`, `current`, `forecast_48h`).
3. `GET /api/v1/plots/{{plot_id}}/weather/history` → `200 OK`.
4. `GET /api/v1/plots/{{plot_id}}/history?metric=temp&compare=api` → `200 OK` (`api_comparison_available: true`).
5. `GET /api/v1/plots/{{plot_id}}/history?metric=ph&compare=api` → `200 OK` (`api_comparison_available: false`, `api_series: []` — karena API cuaca tidak mengukur pH tanah).
6. `GET /api/v1/plots/{{plot_id}}/export.csv` → `200 OK` (`Content-Type: text/csv`).

---

## 9. M10 & M11 — Action Tasks, Notifications & SSE Stream

### Action Tasks (M10)
1. `GET /api/v1/plots/{{plot_id}}/tasks` → `200 OK`.
2. *(Agronomis)* `POST /api/v1/plots/{{plot_id}}/tasks`:
   ```json
   {
     "title": "Pengapuran Dolomit Tahap 1",
     "condition_detected": "pH 5.2",
     "crop_impact": "Serapan NPK turun",
     "exact_action": "Tabur 150 kg/Ha merata",
     "priority": "high",
     "category": "soil_treatment"
   }
   ```
   → `201 Created`.
3. *(Agronomis)* `POST /api/v1/tasks/{{task_id}}/validate` → `200 OK` (`validated_at` terisi).
4. *(Petani)* `PATCH /api/v1/tasks/{{task_id}}/status` dengan `{ "status": "completed" }` → `200 OK`.

### Notifications & SSE (M11)
1. `GET /api/v1/notifications` → `200 OK`.
2. `PUT /api/v1/me/notification-preferences`:
   ```json
   {
     "preferences": [
       { "channel": "in_app", "enabled": true, "quiet_from": "22:00", "quiet_to": "06:00" },
       { "channel": "whatsapp", "enabled": false }
     ]
   }
   ```
   → `200 OK`.
3. `GET /api/v1/me/notification-preferences` → `200 OK`.
4. `GET /api/v1/stream` → `200 OK` (`Content-Type: text/event-stream`).

---

## 10. M12 & M13 — Presigned Uploads, Consultations & Field Visits

### Presigned Upload (3 Tahap — M12)
1. `POST /api/v1/uploads/presign`:
   ```json
   {
     "kind": "leaf_photo",
     "mime_type": "image/jpeg",
     "size_bytes": 102400
   }
   ```
   → `201 Created` (simpan `attachment.public_id` ke `{{attachment_id}}`).
2. `PUT /api/v1/uploads/{{attachment_id}}/content` → pilih tab **Body → binary** di Postman, upload gambar `.jpg` (< 8 MB) → `200 OK`.
3. `POST /api/v1/uploads/{{attachment_id}}/confirm` → `200 OK` (`confirmed_at` & `checksum_sha256` terisi).

### Consultations (M12)
1. *(Petani)* `POST /api/v1/plots/{{plot_id}}/consultations` dengan `{ "subject": "Daun jagung bercak coklat" }` → `201 Created`.
2. *(Petani)* `POST /api/v1/consultations/{{consultation_id}}/messages` dengan `{ "message": "Mohon dicek", "attach_sensor_snapshot": true }` → `201 Created` (`attached_sensor_snapshot` dibangun oleh server).
3. `GET /api/v1/consultations/{{consultation_id}}/messages` → `200 OK`.
4. *(Agronomis)* `PATCH /api/v1/consultation-messages/{{message_id}}/diagnosis` dengan `{ "is_agronomist_validated": true }` → `200 OK`.
5. *(Agronomis)* `POST /api/v1/consultations/{{consultation_id}}/resolve` → `200 OK`.

### Field Visits & Double-Booking Check (M13)
1. *(Petani)* `POST /api/v1/visits` dengan `{ "land_plot_id": <plot_numeric_id>, "purpose": "Cek kesuburan tanah" }` → `201 Created`.
2. *(Company Admin)* `PATCH /api/v1/visits/{{visit_id}}`:
   ```json
   {
     "status": "scheduled",
     "assigned_officer_id": 2,
     "scheduled_at": "2026-12-20T09:00:00Z"
   }
   ```
   → `200 OK`.
3. **Negative Case (Double-Booking ±2 jam):** Jadwalkan visit kedua untuk `assigned_officer_id: 2` pada `2026-12-20T10:00:00Z` → **`409 Conflict` (`code: "officer_double_booked"`)**.

---

## 11. M14, M15 & M17 — Crop Cycles, Calendar, Company Portal & Logistics

1. *(Petani)* `POST /api/v1/plots/{{plot_id}}/cycles` dengan `{ "crop_id": 1, "planting_date": "2026-12-15" }` → `201 Created` (otomatis buat 4 fase: `tillage`, `planting`, `maintenance`, `harvest`; `estimated_yield_tons: null`).
   - *(Negative Case)* Kirim ulang pada plot yang sama → **`409 Conflict` (`code: "active_cycle_exists"`)**.
2. *(Petani)* `PATCH /api/v1/cycles/{{cycle_id}}/phase` dengan `{ "phase": "planting" }` → `200 OK`.
3. *(Petani)* `GET /api/v1/plots/{{plot_id}}/calendar` → `200 OK`.
4. *(Login `company_admin` / `agronomist`)*:
   - `GET /api/v1/company/dashboard` → `200 OK` (KPI hanya menghitung blok ber-consent).
   - `GET /api/v1/company/plots` → `200 OK` (GeoJSON `FeatureCollection`).
   - `GET /api/v1/company/incidents` → `200 OK`.
   - `GET /api/v1/company/consultations` → `200 OK`.
   - `GET /api/v1/company/harvest-forecast` → `200 OK`.
5. *(Login `company_admin`)*:
   - `POST /api/v1/company/logistics-jobs`:
     ```json
     {
       "crop_cycle_id": "{{cycle_id}}",
       "job_type": "lime_delivery",
       "scheduled_at": "2026-12-18T08:00:00Z",
       "quantity": 500,
       "unit": "kg"
     }
     ```
     → `201 Created`.
   - `PATCH /api/v1/company/logistics-jobs/{{job_id}}` dengan `{ "status": "in_transit" }` → `200 OK`.

---

## 12. M18 & M19 — Admin & Append-Only Audit Logs

*(Login sebagai `super_admin`: `superadmin@ecoagro.test` / `password`)*
1. `PATCH /api/v1/admin/companies/{{company_id}}/verify` dengan `{ "is_verified": true }` → `200 OK`.
2. `GET /api/v1/admin/integration-runs` → `200 OK`.
3. `GET /api/v1/admin/audit-logs` → `200 OK` (tercatat semua aksi: login, consent, formula validation, task validation, export CSV, verifikasi perusahaan).

---

## 13. AI & GIS Microservice (FastAPI — Port `8001`)

Gunakan header: `X-Internal-Key: ecoagro-secret-key-2026`

1. **Spore Cone GIS:** `POST http://127.0.0.1:8001/gis/spore-cone`
   ```json
   {
     "origin_lat": -8.1335,
     "origin_lng": 113.2248,
     "wind_bearing_deg": 45,
     "radius_meters": 500,
     "spread_angle_deg": 30,
     "candidate_plots": [
       {
         "plot_id": 3,
         "plot_name": "Blok C",
         "geojson": {
           "type": "Polygon",
           "coordinates": [[[113.2262, -8.1320], [113.2272, -8.1320], [113.2272, -8.1312], [113.2262, -8.1312], [113.2262, -8.1320]]]
         }
       }
     ]
   }
   ```
   → `200 OK`, mengembalikan `cone_geojson` & `affected_plots`.
2. **Diagnosa Daun AI:** `POST http://127.0.0.1:8001/ai/diagnose-leaf` (Body: `form-data`, key `image` bertipe File) → `200 OK`.

---

## 14. Verifikasi Otomatis Sekali Jalan (PHPUnit)

Untuk memastikan seluruh endpoint & aturan bisnis tetap hijau setelah perubahan kode apa pun:
```powershell
cd d:\PEMOGRAMAN\LOMBA\ecoagro-hub\backend-laravel
php vendor/phpunit/phpunit/phpunit
```
Target: **22/22 tests PASSED (221 assertions)**.
