# EcoAgro Hub — Fullstack Eco-IoT & Agro-Collaboration Platform

Platform fullstack pemantauan lahan dual-mode (**API BMKG/NASA ⇄ Sensor IoT**), peta GIS interaktif, decision engine agronomi, kolaborasi petani–agronomis (**Human-in-the-Loop**), serta layanan AI & GIS (spore drift & pra-diagnosa daun) untuk **EcoAgro Hub**.

---

## Arsitektur & Struktur Proyek

```text
EcoAgro_Hub/
├── backend-laravel/     # REST API utama (Laravel 13, PHP 8.3, Sanctum, Spatie RBAC, Reverb, MySQL 8.4)
├── ai-gis-service/      # Microservice AI & GIS (Python FastAPI + Shapely)
├── frontend-web/        # Frontend SPA (React 19, Vite 6, TypeScript, Tailwind CSS v4, shadcn/ui, Leaflet)
├── docker-compose.yml   # Infrastruktur lokal: MySQL 8.4 (port 3307), Redis 7 (6379), MinIO (9000/9001)
├── API-ENDPOINTS.md     # Daftar lengkap 81+ endpoint terverifikasi (siap pakai untuk tim Frontend)
├── API-TESTING-GUIDE.md # Panduan testing Postman & PHPUnit
├── PRD-backend.md       # Spesifikasi kebutuhan backend (M1–M19)
├── ERD.md               # Entity-Relationship Diagram
├── schema.prisma        # Referensi skema data
└── documentation.md     # Panduan teknis & konvensi
```

### Fitur Utama yang Sudah Terimplementasi & Terverifikasi
- **M1 Auth & RBAC:** Register, Login, Refresh Token Rotation + deteksi reuse keluarga token, profil `/me`, undang staf mitra (`client`, `agronomist`, `company_admin`, `super_admin`).
- **M2 Partnerships & Consent:** Pengajuan kemitraan, persetujuan berbagi data (`data_sharing_consent`), dan isolasi tenant ketat (perusahaan hanya bisa melihat blok jika kemitraan `active` **dan** `consent = true`).
- **M3 Farms & Plots (GIS):** CRUD kebun & blok lahan, validasi GeoJSON Polygon (ring tertutup, batas wilayah Indonesia, bebas self-intersection, maks 500 Ha), kalkulasi luas geodesik otomatis di server, serta query `?bbox=` (GeoJSON `FeatureCollection`).
- **M4 Reference & Formula Versioning:** Master tanaman + season fits, manajemen versi formula (`draft` → `validated` oleh agronomis).
- **M5 IoT Devices & Ingestion:** Registrasi device (token SHA-256 tampil sekali), rotasi/cabut token, kalibrasi, batch ingestion idempoten (1–100 readings), quality pipeline (`ok`/`suspect`/`invalid`), dan offline detection.
- **M6–M8 Manual Measurements, Weather & Decision Engine:** Dual-mode resolver (IoT ↔ fallback API > 15 menit), proteksi agronomi **`409 dose_locked`** bila pH masih estimasi, perhitungan dolomit, spray window 48 jam (slot 3 jam), crop match, water balance, dan harvest projection.
- **M9–M11 Alerts, Action Tasks & Notifications:** Hysteresis alert (`ph_drop`, `high_wind`, `heavy_rain`), validasi tugas dosis oleh agronomis, notifikasi outbox, preferensi channel, dan SSE `/api/v1/stream`.
- **M12–M15 Consultations, Presigned Uploads, Field Visits, Crop Cycles & Logistics:** Upload gambar presign → PUT → confirm (maks 8 MB), chat + sensor snapshot server-side, cek bentrok kunjungan petugas ±2 jam, siklus tanam & kalender, serta portal mitra & jadwal logistik.
- **M16–M19 History, CSV Export, Admin & Audit Logs:** Riwayat metrik + ekspor CSV, verifikasi mitra, log integrasi, dan tabel `audit_logs` **append-only** (terproteksi trigger MySQL).

---

## Prasyarat

Pastikan perangkat Anda sudah terpasang:
- **Docker Desktop** (untuk MySQL 8.4, Redis, dan MinIO)
- **PHP >= 8.3** & **Composer**
- **Python >= 3.10** (untuk `ai-gis-service`)
- **Node.js >= 20** & **npm >= 10** (untuk `frontend-web`)
- **Git**

---

## Panduan Setup Cepat (Setelah `git clone`)

### 1. Clone Repository
```bash
git clone https://github.com/nopal2008/EcoAgro_Hub.git
cd EcoAgro_Hub
```

### 2. Jalankan Infrastruktur Docker (MySQL, Redis, MinIO)
```bash
docker compose up -d
```
Cek status container:
```bash
docker compose ps
```
Layanan yang aktif:
- **MySQL 8.4:** `127.0.0.1:3307` (`DB: ecoagro_hub`, `User: ecoagro`, `Pass: secretpassword`)
- **Redis 7:** `127.0.0.1:6379`
- **MinIO S3:** API `http://127.0.0.1:9000`, Console `http://127.0.0.1:9001` (`ecoagro` / `ecoagrosecret`)

> **Catatan Docker Hub / DNS (opsional):** Jika saat `docker compose up -d` muncul error `TLS handshake timeout`, tambahkan `"dns": ["8.8.8.8", "1.1.1.1"]` di **Docker Desktop → Settings → Docker Engine** lalu **Apply & Restart**.

### 3. Setup Backend Laravel
```bash
cd backend-laravel
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed
```
*(Di Windows PowerShell, ganti `cp .env.example .env` dengan `Copy-Item .env.example .env`.)*

> File `.env.example` sudah langsung disesuaikan dengan MySQL Docker di port `3307`, Redis, MinIO, Reverb, dan AI-GIS Service. Jika ingin menggunakan MySQL lokal (XAMPP/Laragon di port `3306`), cukup ubah `DB_PORT`, `DB_USERNAME`, dan `DB_PASSWORD` di `.env`.

### 4. Setup AI & GIS Microservice (Python FastAPI)
Buka terminal baru dari root repo:
```bash
cd ai-gis-service
python -m venv .venv
```
Aktifkan virtual environment lalu install dependensi:
- **Windows (PowerShell):**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  ```
- **macOS / Linux:**
  ```bash
  source .venv/bin/activate
  pip install -r requirements.txt
  ```

### 5. Setup Frontend Web (`frontend-web/`)
Buka terminal baru dari root repo:
```bash
cd frontend-web
npm install
```
Salin file environment contoh menjadi `.env.local`:
- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env.local
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env.local
  ```

> File `.env.example` sudah langsung diarahkan ke Backend Laravel (`http://127.0.0.1:8000/api/v1`) dan Reverb lokal (`localhost:8080`). Panduan lengkap struktur, routing, dan alur frontend tersedia di 👉 **[frontend-web/README.md](./frontend-web/README.md)** dan dokumentasi visual PDF di 👉 **[docs/EcoAgro-Hub-Documentation.pdf](./docs/EcoAgro-Hub-Documentation.pdf)**.

---

## Menjalankan Aplikasi

Jalankan layanan pada terminal terpisah (dari root repo `EcoAgro_Hub/`):

1. **Backend API Laravel (port `8000`):**
   ```bash
   cd backend-laravel
   php artisan serve
   ```
2. **AI & GIS Service (port `8001`):**
   - **Windows (PowerShell):**
     ```powershell
     cd ai-gis-service
     .\.venv\Scripts\Activate.ps1
     uvicorn main:app --host 127.0.0.1 --port 8001 --reload
     ```
   - **macOS / Linux:**
     ```bash
     cd ai-gis-service
     source .venv/bin/activate
     uvicorn main:app --host 127.0.0.1 --port 8001 --reload
     ```
3. **Frontend Web SPA (port `5173`):**
   ```bash
   cd frontend-web
   npm run dev
   ```
   Buka browser di **`http://localhost:5173`** (gunakan **Quick Login Akun Demo** di `/login`).
4. **Opsional — Queue Worker & WebSocket Reverb:**
   ```bash
   cd backend-laravel
   php artisan queue:work
   php artisan reverb:start
   ```

### Cek Kesehatan Server
```bash
curl http://127.0.0.1:8000/api/healthz
curl http://127.0.0.1:8000/api/readyz
curl http://127.0.0.1:8000/api/system-check
curl http://127.0.0.1:8001/health
```

---

## Akun Demo (Hasil Seeder)

| Role | Email | Password |
|---|---|---|
| `client` (Petani) | `budi@ecoagro.test` | `password` |
| `agronomist` | `ahmad@ptpertanian.test` | `password` |
| `company_admin` | `admin@ptpertanian.test` | `password` |
| `super_admin` | `superadmin@ecoagro.test` | `password` |

---

## Dokumentasi API untuk Tim Frontend

Seluruh daftar endpoint (`/api/v1/*` + AI-GIS), format request/response, status code, dan error RFC 9457 tersedia lengkap di:
👉 **[API-ENDPOINTS.md](./API-ENDPOINTS.md)**

- Base URL Frontend: `http://127.0.0.1:8000/api/v1`

---

## Menjalankan Automated Tests

```bash
cd backend-laravel
php vendor/phpunit/phpunit/phpunit
```
Seluruh test suite (unit, integrasi IoT, agronomy safety `409 dose_locked`, tenant consent matrix, trigger append-only `audit_logs`, dan smoke test seluruh endpoint v1) menggunakan SQLite in-memory sehingga tidak mengubah data MySQL lokal Anda.
