# EcoAgro Hub — Daftar Lengkap Endpoint API (Verified)

**Base URL (Laravel Backend):** `http://127.0.0.1:8000/api/v1`  
**Base URL (Health / Legacy):** `http://127.0.0.1:8000/api`  
**Base URL (AI & GIS Service):** `http://127.0.0.1:8001`  
**Status Verifikasi:** Semua endpoint telah diuji otomatis end-to-end (**22/22 test suite, 221 assertions PASSED**).

---

## Panduan Cepat untuk Tim Frontend

- **Header wajib (setelah login):**
  ```http
  Accept: application/json
  Content-Type: application/json
  Authorization: Bearer <access_token>
  ```
- **Identifier (`{plot}`, `{farm}`, `{partnership}`, `{device}`, `{alert}`, `{task}`, `{cycle}`, `{job}`, `{formula}`, `{attachment}`, `{notification}`):**
  Semua endpoint v1 mendukung **`public_id` (UUID)** (dan sebagian juga menerima `id` numerik untuk kompatibilitas). Gunakan `public_id` sebagai standar di frontend.
- **Format Error (RFC 9457 `application/problem+json`):**
  ```json
  {
    "type": "https://ecoagro.hub/errors/dose_locked",
    "title": "Dose Calculation Locked",
    "status": 409,
    "code": "dose_locked",
    "detail": "Perhitungan dosis dolomit dikunci karena pH tanah berasal dari estimasi atau belum tersedia."
  }
  ```
- **Akun Demo (hasil `php artisan migrate:fresh --seed`):**
  | Role | Email | Password |
  |---|---|---| 
  | `client` (Petani) | `budi@ecoagro.test` | `password` |
  | `agronomist` | `ahmad@ptpertanian.test` | `password` |
  | `company_admin` | `admin@ptpertanian.test` | `password` |
  | `super_admin` | `superadmin@ecoagro.test` | `password` |

---

## 0. Health & System Check

| Method | Endpoint | Auth | Keterangan | Status |
|---|---|---|---|---|
| `GET` | `/api/healthz` | Public | Liveness check server | `200` |
| `GET` | `/api/readyz` | Public | Readiness check (cek koneksi MySQL) | `200` / `503` |
| `GET` | `/api/system-check` | Public | Status integrasi sistem (DB + AI-GIS) | `200` |

---

## M1. Authentication & Accounts

| Method | Endpoint | Auth / Role | Request Body / Params | Status |
|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | `{ name, email, phone?, password, password_confirmation }` → returns `access_token`, `refresh_token`, `user` | `201` |
| `POST` | `/api/v1/auth/login` | Public | `{ email, password, device_name? }` → returns `access_token` (15m), `refresh_token` | `200` |
| `POST` | `/api/v1/auth/refresh` | Public | `{ refresh_token }` (rotasi token; reuse token lama otomatis mencabut 1 keluarga token) | `200` / `401` |
| `POST` | `/api/v1/auth/logout` | Bearer | `{ refresh_token? }` | `200` |
| `GET` | `/api/v1/me` | Bearer | Profil user + roles + `notification_preferences` | `200` |
| `PATCH` | `/api/v1/me` | Bearer | `{ name?, phone?, avatar_url? }` | `200` |
| `POST` | `/api/v1/companies/{company}/staff` | `company_admin`, `super_admin` | `{ name, email, phone?, role: "agronomist"\|"company_admin", password }` | `201` |

---

## M2. Companies, Partnerships & Consent

> **Aturan keras tenant:** `agronomist` dan `company_admin` hanya bisa melihat blok lahan jika `partnerships.status = 'active'` **dan** `data_sharing_consent = true`.

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/companies` | Bearer | Query: `?verified=true` | `200` |
| `GET` | `/api/v1/partnerships` | Bearer | Daftar kemitraan sesuai role | `200` |
| `POST` | `/api/v1/partnerships` | `client` | `{ company_id }` (public_id / id) | `201` / `409` |
| `PATCH` | `/api/v1/partnerships/{partnership}` | Company / Farmer | `{ status: "active"\|"rejected"\|"ended" }` | `200` |
| `PUT` | `/api/v1/partnerships/{partnership}/consent` | `client`, `super_admin` | `{ granted: true\|false }` (audit-logged) | `200` |
| `POST` | `/api/v1/plots/{plot}/partnership` | `client`, `super_admin` | `{ partnership_id }` (harus `active`) | `200` |

---

## M3. Farms & Plots (GIS)

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/farms` | Bearer | Daftar kebun milik petani | `200` |
| `POST` | `/api/v1/farms` | Bearer | `{ name, address?, region_code?, timezone? }` | `201` |
| `GET` | `/api/v1/farms/{farm}` | Owner / Admin | Detail kebun beserta daftar `plots` | `200` |
| `PATCH` | `/api/v1/farms/{farm}` | Owner / Admin | `{ name?, address?, region_code?, timezone? }` | `200` |
| `DELETE` | `/api/v1/farms/{farm}` | Owner / Admin | Soft delete kebun | `200` |
| `POST` | `/api/v1/farms/{farm}/plots` | Owner / Admin | `{ name, geometry (GeoJSON Polygon), soil_type, target_ph?, bmkg_adm4_code?, active_mode? }` (validasi poligon + hitung `area_hectares` otomatis di server) | `201` / `422` |
| `GET` | `/api/v1/plots` | Bearer | Daftar blok lahan. Tambahkan `?bbox=minLng,minLat,maxLng,maxLat` untuk output GeoJSON `FeatureCollection` | `200` |
| `POST` | `/api/v1/plots` | Bearer | Buat plot langsung (kompatibilitas lama) | `201` |
| `GET` | `/api/v1/plots/{plot}` | Visible plot | Detail blok lahan | `200` |
| `PATCH` | `/api/v1/plots/{plot}/mode` | `client`, `super_admin` | `{ mode: "api"\|"iot" }` | `200` |
| `GET` | `/api/v1/plots/{plot}/dashboard` | Visible plot | Query: `?mode=api\|iot` (dual-mode dashboard + provenance + `dose_locked`) | `200` |
| `POST` | `/api/v1/plots/{plot}/sync-weather` | Visible plot | Sinkronisasi cuaca eksternal (BMKG / Open-Meteo / NASA POWER) | `200` / `502` |

---

## M4. Reference Data & Formula Versions

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/crops` | Public | Daftar master tanaman beserta `season_fits` | `200` |
| `POST` | `/api/v1/admin/crops` | `super_admin` | `{ name, min_ph, max_ph, optimal_temp_min, optimal_temp_max, preferred_season, growth_duration_days, season_fits? }` | `201` |
| `GET` | `/api/v1/admin/formulas` | Bearer | Query: `?code=dolomite_dose\|spray_window\|alerts` | `200` |
| `POST` | `/api/v1/admin/formulas` | `agronomist`, `super_admin` | `{ code, params: {...}, source_ref? }` (status awal `draft`) | `201` |
| `POST` | `/api/v1/admin/formulas/{formula}/validate` | `agronomist`, `super_admin` | Menandai formula menjadi `validated` (audit-logged) | `200` |

---

## M5. IoT Devices, Calibrations & Ingestion

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/plots/{plot}/devices` | Visible plot | Daftar perangkat IoT aktif pada blok | `200` |
| `POST` | `/api/v1/plots/{plot}/devices` | Owner / Admin | `{ device_code, connectivity?, firmware_version?, latitude?, longitude? }` → `device_token` hanya ditampilkan **sekali** | `201` |
| `POST` | `/api/v1/devices/{device}/rotate-token` | Owner / Admin | Rotasi token (token lama langsung invalid) | `200` |
| `DELETE` | `/api/v1/devices/{device}` | Owner / Admin | Cabut akses perangkat (`revoked_at`) | `200` |
| `POST` | `/api/v1/devices/{device}/calibrations` | Owner / Admin | `{ sensor, method?, offset_value?, slope_value?, calibrated_at, next_due_at?, note? }` | `201` |
| `GET` | `/api/v1/devices/{device}/readings` | Visible plot | Query: `?from=&to=&bucket=raw\|hour\|day` | `200` |
| `POST` | `/api/v1/iot/readings` | `Bearer <device_token>` atau `X-Device-Token` | Batch (1–100): `{ readings: [{ recorded_at, soil_ph, soil_moisture_pct, air_temp_c, air_humidity_pct, wind_speed_kmh, wind_dir_deg }] }` → `202 { accepted, duplicates, rejected }` (juga mendukung payload single-reading lama → `201`) | `202` / `201` |

---

## M6. Manual Measurements

| Method | Endpoint | Auth / Role | Request Body | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/plots/{plot}/measurements` | Visible plot | Riwayat pengukuran pH manual | `200` |
| `POST` | `/api/v1/plots/{plot}/measurements` | Visible plot | `{ method: "test_kit"\|"lab"\|"handheld_meter", soil_ph, measured_at, lab_reference?, note? }` (membuka kunci `dose_locked` hingga 14 hari) | `201` |

---

## M7, M8 & M16. Weather, Decision Engine, History & Export

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/plots/{plot}/weather` | Visible plot | Cuaca saat ini + prakiraan 48 jam (`source`, `fetched_at`) | `200` |
| `GET` | `/api/v1/plots/{plot}/weather/history` | Visible plot | Query: `?from=&to=` | `200` |
| `GET` | `/api/v1/plots/{plot}/decision-summary` | Visible plot | Ringkasan lengkap dashboard (kondisi efektif, provenance, `dose_locked`, dolomit, spray window, alert, task, rekomendasi tanaman) | `200` |
| `POST` | `/api/v1/plots/{plot}/calculations/{kind}` | Visible plot | `{kind}`: `dolomite` (mengembalikan **`409 dose_locked`** jika pH estimasi), `spray_window`, `crop_match`, `water_balance`, `harvest_projection` | `201` / `409` |
| `GET` | `/api/v1/plots/{plot}/history` | Visible plot | Query: `?metric=temp\|wind\|ph&from=&to=&compare=api` (khusus `ph`, `api_comparison_available: false`) | `200` |
| `GET` | `/api/v1/plots/{plot}/export.csv` | Visible plot | Download stream CSV pembacaan sensor (audit-logged) | `200` |

---

## M9. Alerts (Hysteresis & Deduplication)

| Method | Endpoint | Auth / Role | Query / Keterangan | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/alerts` | Bearer | Query: `?state=open\|acknowledged\|resolved&plot_id=` | `200` |
| `POST` | `/api/v1/alerts/{alert}/acknowledge` | Visible plot | Tandai alert sudah diketahui | `200` |
| `POST` | `/api/v1/alerts/{alert}/resolve` | Visible plot | Selesaikan alert & hitung ulang `plots.risk_status` | `200` |

---

## M10. Action Tasks

| Method | Endpoint | Auth / Role | Request Body | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/plots/{plot}/tasks` | Visible plot | Daftar tugas harian blok | `200` |
| `POST` | `/api/v1/plots/{plot}/tasks` | Bearer | `{ title, condition_detected, crop_impact, exact_action, priority, category, due_at? }` | `201` |
| `PATCH` | `/api/v1/tasks/{task}/status` | Visible plot | `{ status: "pending"\|"in_progress"\|"completed" }` | `200` |
| `POST` | `/api/v1/tasks/{task}/validate` | `agronomist`, `super_admin` | Validasi tugas dosis oleh agronomis (audit-logged) | `200` |

---

## M11. Notifications & Realtime Stream (SSE)

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/notifications` | Bearer | Query: `?status=queued\|sent\|read` | `200` |
| `PATCH` | `/api/v1/notifications/{notification}/read` | Owner | Tandai notifikasi sudah dibaca | `200` |
| `GET` | `/api/v1/me/notification-preferences` | Bearer | Preferensi channel & quiet hours | `200` |
| `PUT` | `/api/v1/me/notification-preferences` | Bearer | `{ preferences: [{ channel: "in_app"\|"push"\|"whatsapp"\|"sms", enabled, quiet_from?, quiet_to? }] }` | `200` |
| `GET` | `/api/v1/stream` | Bearer | Server-Sent Events (`text/event-stream`) | `200` |

---

## M12. Consultations & Presigned Uploads

| Method | Endpoint | Auth / Role | Request Body | Status |
|---|---|---|---|---|
| `POST` | `/api/v1/uploads/presign` | Bearer | `{ kind: "leaf_photo"\|"attachment"\|"report", mime_type: "image/jpeg"\|"image/png"\|"image/webp", size_bytes (<= 8MB) }` | `201` |
| `PUT` | `/api/v1/uploads/{attachment}/content` | Owner | Raw binary image body atau multipart `file` | `200` |
| `POST` | `/api/v1/uploads/{attachment}/confirm` | Owner | Verifikasi file, ukuran, MIME & checksum SHA-256 | `200` |
| `POST` | `/api/v1/plots/{plot}/consultations` | Visible plot | `{ subject }` | `201` |
| `GET` | `/api/v1/consultations/{consultation}/messages` | Participant / Company | Riwayat pesan konsultasi | `200` |
| `POST` | `/api/v1/consultations/{consultation}/messages` | Participant / Company | `{ message?, image?, attach_sensor_snapshot?: boolean }` (snapshot selalu dibangun server) | `201` |
| `PATCH` | `/api/v1/consultation-messages/{message}/diagnosis` | `agronomist`, `company_admin`, `super_admin` | `{ is_agronomist_validated: boolean }` | `200` |
| `POST` | `/api/v1/consultations/{consultation}/resolve` | Participant / Company | Tutup konsultasi (`status = resolved`) | `200` |

---

## M13. Field Visits

| Method | Endpoint | Auth / Role | Request Body | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/visits` | Bearer | Daftar jadwal kunjungan | `200` |
| `POST` | `/api/v1/visits` | Visible plot | `{ land_plot_id, purpose }` | `201` |
| `PATCH` | `/api/v1/visits/{visit}` | Company / Farmer | `{ status: "scheduled"\|"completed"\|"cancelled", assigned_officer_id?, scheduled_at?, officer_notes? }` (otomatis menolak bentrok jadwal petugas ±2 jam dengan **`409 officer_double_booked`**) | `200` / `409` |

---

## M14. Crop Cycles & Calendar

| Method | Endpoint | Auth / Role | Request Body | Status |
|---|---|---|---|---|
| `POST` | `/api/v1/plots/{plot}/cycles` | Visible plot | `{ crop_id, planting_date }` (maks 1 siklus aktif per blok; otomatis buat 4 fase rencana) | `201` / `409` |
| `PATCH` | `/api/v1/cycles/{cycle}/phase` | Visible plot | `{ phase: "tillage"\|"planting"\|"maintenance"\|"harvest", status?, actual_harvest_date?, actual_yield_tons? }` | `200` |
| `GET` | `/api/v1/plots/{plot}/calendar` | Visible plot | Fase siklus aktif, outlook hujan, dan jadwal logistik | `200` |

---

## M15 & M17. Company Portal & Logistics

| Method | Endpoint | Auth / Role | Request Body / Query | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/company/dashboard` | `agronomist`, `company_admin`, `super_admin` | KPI blok ber-consent, luas total, status risiko, alert & konsultasi terbuka | `200` |
| `GET` | `/api/v1/company/plots` | Company / Admin | GeoJSON `FeatureCollection` (ketat terfilter active partnership + consent) | `200` |
| `GET` | `/api/v1/company/incidents` | Company / Admin | Daftar alert terbuka pada blok mitra | `200` |
| `GET` | `/api/v1/company/consultations` | Company / Admin | Query: `?status=open\|resolved` | `200` |
| `GET` | `/api/v1/company/harvest-forecast` | Company / Admin | Estimasi panen per petani (`estimated_yield_tons` & `ndvi_index` bernilai `null` jika belum ada data valid) | `200` |
| `POST` | `/api/v1/company/logistics-jobs` | `company_admin`, `super_admin` | `{ crop_cycle_id, job_type: "lime_delivery"\|"fertilizer_delivery"\|"harvest_pickup", scheduled_at, quantity?, unit?, note? }` | `201` |
| `PATCH` | `/api/v1/company/logistics-jobs/{job}` | `company_admin`, `super_admin` | `{ status?: "planned"\|"in_transit"\|"done"\|"cancelled", scheduled_at?, quantity?, unit?, note? }` | `200` |

---

## M18 & M19. Admin & Audit Logs

| Method | Endpoint | Auth / Role | Request Body / Keterangan | Status |
|---|---|---|---|---|
| `PATCH` | `/api/v1/admin/companies/{company}/verify` | `super_admin` | `{ is_verified: boolean }` (audit-logged) | `200` |
| `GET` | `/api/v1/admin/integration-runs` | `super_admin` | Log kesehatan integrasi eksternal | `200` |
| `GET` | `/api/v1/admin/audit-logs` | `super_admin` | Jejak audit append-only (terproteksi trigger DB) | `200` |

---

## AI & GIS Microservice (FastAPI — Port `8001`)

| Method | Endpoint | Header | Request Body | Status |
|---|---|---|---|---|
| `GET` | `/health` | - | Health check AI-GIS service | `200` |
| `POST` | `/gis/spore-cone` | `X-Internal-Key: ecoagro-secret-key-2026` | `{ origin_lat, origin_lng, wind_bearing_deg, radius_meters?, spread_angle_deg?, candidate_plots: [...] }` | `200` |
| `POST` | `/ai/diagnose-leaf` | `X-Internal-Key: ecoagro-secret-key-2026` | Multipart form-data `image` | `200` |
