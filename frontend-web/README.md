# EcoAgro Hub — Frontend Web (React 19 + Vite + TypeScript SPA)

Antarmuka web resmi **EcoAgro Hub** untuk pemantauan lahan dual-mode (**API BMKG/NASA ⇄ Sensor IoT**), peta GIS interaktif, mesin keputusan agronomi berbasis pH, kolaborasi **Petani–Agronomis (Human-in-the-Loop)**, Portal Mitra PT Pertanian, dan Panel Super Admin.

> **Sumber Kebenaran Backend:** Seluruh endpoint, payload, dan skema error mengikuti [`../API-ENDPOINTS.md`](../API-ENDPOINTS.md) (Laravel API di `http://127.0.0.1:8000/api/v1` dan AI-GIS FastAPI di `http://127.0.0.1:8001`). **Tidak ada mock data statis** — seluruh halaman terhubung langsung ke API nyata.

---

## 1. Tech Stack

| Kategori | Library / Teknologi | Keterangan |
|---|---|---|
| **Core & Build** | React 19 + Vite 6 + TypeScript 5.9 | SPA murni, HMR cepat, *code-splitting* otomatis |
| **Routing** | `react-router-dom` v7 | `<BrowserRouter>`, nested layout `<AppShell />`, `React.lazy`, `RoleGuard` |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/vite`) + `shadcn/ui` (`@base-ui/react`) + `lucide-react` | Tema terang minimalis ala AdminCN + *dark mode* via `ThemeProvider` lokal |
| **Data Fetching** | `@tanstack/react-query` v5 + `axios` | Caching, auto-invalidation via SSE, *single-flight refresh token* |
| **State Global** | `zustand` (`persist`) | Menyimpan sesi token, profil user, dan `activePlotPublicId` |
| **GIS & Peta** | `leaflet` + `react-leaflet` + `@geoman-io/leaflet-geoman-free` | Layer satelit Esri/OSM, render GeoJSON poligon, gambar poligon blok baru, kerucut spora |
| **Grafik & Tabel** | `recharts` + `@tanstack/react-table` | Grafik historis IoT vs API & prakiraan hujan 48 jam |
| **Form & Validasi** | `react-hook-form` + `zod` + `@hookform/resolvers` | Validasi sisi klien + pemetaan error `422` dari Laravel |
| **Notifikasi & Realtime** | `sonner` + SSE (`fetch` stream) + `laravel-echo` / `pusher-js` | Toast notifikasi, stream `/api/v1/stream`, dukungan opsional Reverb |

---

## 2. Prasyarat & Setup Cepat

### Prasyarat
1. **Node.js >= 20** dan **npm >= 10**.
2. **Backend Laravel** berjalan di `http://127.0.0.1:8000` (`php artisan serve` + `php artisan migrate:fresh --seed`).
3. **AI & GIS Service (FastAPI)** berjalan di `http://127.0.0.1:8001` (`uvicorn main:app --host 127.0.0.1 --port 8001`).
4. Cek kesehatan backend sebelum membuka frontend:
   ```bash
   curl http://127.0.0.1:8000/api/healthz
   curl http://127.0.0.1:8000/api/readyz
   curl http://127.0.0.1:8001/health
   ```

### Instalasi & Menjalankan Dev Server (Windows / macOS / Linux)

1. **Masuk ke folder frontend & install dependensi:**
   ```bash
   cd frontend-web
   npm install
   ```
   *(Di Windows, jika muncul error PowerShell execution policy saat menjalankan `npm`, jalankan `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` di PowerShell atau gunakan Command Prompt / Git Bash.)*

2. **Salin file environment `.env.example` → `.env.local`:**
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env.local
     ```
   - **Windows (CMD):**
     ```cmd
     copy .env.example .env.local
     ```
   - **macOS / Linux:**
     ```bash
     cp .env.example .env.local
     ```

   Isi default `.env.local`:
   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
   VITE_HEALTH_BASE_URL=http://127.0.0.1:8000/api
   VITE_REVERB_APP_KEY=hgkkeew0jmbdmz0ubfr1
   VITE_REVERB_HOST=localhost
   VITE_REVERB_PORT=8080
   VITE_REVERB_SCHEME=http
   ```

3. **Jalankan server development:**
   ```bash
   npm run dev
   ```
   Buka browser di **`http://localhost:5173`**.

> **Dokumentasi Visual Lengkap (PDF & Markdown):** Lihat [`../docs/EcoAgro-Hub-Documentation.pdf`](../docs/EcoAgro-Hub-Documentation.pdf) dan [`../docs/EcoAgro-Hub-System-Documentation.md`](../docs/EcoAgro-Hub-System-Documentation.md) untuk panduan visual per card, per tombol, Before/After, serta checklist QA.

### Perintah NPM Tersedia
| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan Vite dev server (`http://localhost:5173`) |
| `npm run check-types` | Mengecek tipe TypeScript (`tsc --noEmit`) tanpa build |
| `npm run build` | Type-check (`tsc -b`) + build produksi ke folder `dist/` |
| `npm run preview` | Menjalankan preview lokal hasil build `dist/` |
| `npm run clean` | Menghapus folder `dist/` |

---

## 3. Akun Demo (Hasil Seeder Backend)

Pada halaman `/login`, tersedia panel **Quick Login Akun Demo** (1 klik untuk mengisi email & password otomatis):

| Peran (`role`) | Email | Password | Halaman Awal Setelah Login |
|---|---|---|---|
| **Petani (`client`)** | `budi@ecoagro.test` | `password` | `/dashboard` |
| **Agronomis (`agronomist`)** | `ahmad@ptpertanian.test` | `password` | `/mitra/command-center` |
| **Admin Mitra (`company_admin`)** | `admin@ptpertanian.test` | `password` | `/mitra/command-center` |
| **Super Admin (`super_admin`)** | `superadmin@ecoagro.test` | `password` | `/admin/mitra` |

---

## 4. Struktur Folder (`frontend-web/src/`)

```text
frontend-web/
├── index.html                        # Entry HTML SPA (mount #root -> src/main.tsx)
├── vite.config.ts                    # Konfigurasi Vite, @tailwindcss/vite, alias @/*, manualChunks
├── tsconfig.json                     # Konfigurasi TypeScript (strict, path alias @/*)
├── .env.local                        # Environment variables (prefix VITE_*)
└── src/
    ├── main.tsx                      # Entry point ReactDOM.createRoot
    ├── App.tsx                       # <BrowserRouter>, <Routes>, React.lazy, dan <RoleGuard>
    ├── index.css                     # Token tema CSS (Tailwind v4, light/dark, semantik agronomi)
    ├── vite-env.d.ts                 # Definisi tipe ImportMetaEnv (VITE_*)
    │
    ├── types/
    │   └── api.ts                    # Seluruh TypeScript interface request/response backend
    │
    ├── store/
    │   └── auth.ts                   # Zustand persisted store (token, user, activePlotPublicId, hasRole)
    │
    ├── lib/
    │   ├── utils.ts                  # Helper cn() (clsx + tailwind-merge)
    │   ├── api/
    │   │   ├── client.ts             # Axios instance + Single-Flight Refresh Token Rotation Mutex
    │   │   ├── problem.ts            # Parser error RFC 9457 (409 dose_locked, officer_double_booked, 422)
    │   │   └── endpoints.ts          # Kumpulan fungsi API terstruktur (authApi, plotApi, decisionApi, dll.)
    │   └── realtime/
    │       ├── sse.ts                # Stream reader SSE GET /api/v1/stream dengan Bearer header
    │       └── echo.ts               # Client opsional Laravel Reverb (graceful fallback)
    │
    ├── components/
    │   ├── Providers.tsx             # QueryClientProvider + ThemeProvider + TooltipProvider + Toaster
    │   ├── ThemeProvider.tsx         # Light/Dark mode ringan berbasis localStorage + class html.dark
    │   ├── layout/
    │   │   └── AppShell.tsx          # Sidebar dinamis per role, Top Header, Dual-Mode Pill, Plot Selector, Bell
    │   ├── dashboard/
    │   │   ├── PhGauge.tsx           # Gauge semi-lingkaran pH (indikator titik presisi pada busur)
    │   │   ├── ManualPhModal.tsx     # Modal input pH manual (membuka 409 dose_locked selama 14 hari)
    │   │   └── RequestVisitModal.tsx # Modal ajukan kunjungan petugas lapangan PT Pertanian
    │   ├── map/
    │   │   ├── DashboardMiniMap.tsx  # Peta Leaflet (Satelit/OSM, poligon risk_status, IoT pins, spore cone)
    │   │   └── InteractiveGeomanMap.tsx # Peta Leaflet + Geoman untuk gambar poligon blok lahan baru
    │   └── ui/                       # Komponen shadcn/ui reusable (Button, Card, Dialog, Tabs, dll.)
    │
    └── pages/
        ├── LandingPage.tsx           # / — Halaman publik EcoAgro Hub
        ├── LoginPage.tsx             # /login — Form login + Quick Login 4 akun demo
        ├── RegisterPage.tsx          # /register — Registrasi akun petani baru
        ├── DashboardPage.tsx         # /dashboard — Dashboard utama blok lahan petani
        ├── PetaPage.tsx              # /peta — GIS layar penuh (draw polygon) + manajemen Alerts
        ├── RekomendasiPage.tsx       # /rekomendasi — Dolomit, Spray Window 48j, Crop Match, Neraca Air, Katalog
        ├── KolaborasiPage.tsx        # /kolaborasi — Kemitraan + Consent, Chat + AI Daun 3-step, Kunjungan
        ├── KalenderPage.tsx          # /kalender — Siklus tanam 4 fase & jadwal logistik
        ├── RiwayatPage.tsx           # /riwayat — Grafik Recharts, Export CSV, IoT Device & Kalibrasi
        ├── PengaturanPage.tsx        # /pengaturan — Profil user & preferensi notifikasi + quiet hours
        ├── mitra/
        │   ├── CommandCenterPage.tsx # /mitra/command-center — KPI mitra, peta consent, incident feed
        │   ├── ValidasiPage.tsx      # /mitra/validasi — HITL Approval Center (AI Daun, Dosis, Formula)
        │   ├── KonsultasiPage.tsx    # /mitra/konsultasi — Balas chat petani & jadwal kunjungan (±2j guard)
        │   ├── PanenLogistikPage.tsx # /mitra/panen-logistik — Proyeksi panen & kelola logistik
        │   └── StafPage.tsx          # /mitra/staf — Undang staf & setujui kemitraan
        └── admin/
            ├── AdminMitraPage.tsx    # /admin/mitra — Verifikasi perusahaan mitra & tambah master tanaman
            └── AdminAuditPage.tsx    # /admin/audit — Integration Runs & Audit Logs append-only
```

---

## 5. Peta Rute & Role Access Matrix

Semua rute didefinisikan terpusat di [`src/App.tsx`](src/App.tsx). Halaman workspace dibungkus `<AppShell />` (otomatis redirect ke `/login` jika belum login), dan halaman khusus peran dilindungi `<RoleGuard allowed={[...]}>`.

| Path | Komponen | Akses Role |
|---|---|---|
| `/` | `LandingPage` | Publik |
| `/login`, `/register` | `LoginPage`, `RegisterPage` | Publik |
| `/dashboard` | `DashboardPage` | `client`, `super_admin` |
| `/peta` | `PetaPage` | `client`, `super_admin` |
| `/rekomendasi` | `RekomendasiPage` | `client`, `super_admin` |
| `/kolaborasi` | `KolaborasiPage` | `client`, `super_admin` |
| `/kalender` | `KalenderPage` | `client`, `super_admin` |
| `/riwayat` | `RiwayatPage` | `client`, `super_admin` |
| `/pengaturan` | `PengaturanPage` | Semua user login |
| `/mitra/command-center` | `CommandCenterPage` | `agronomist`, `company_admin`, `super_admin` |
| `/mitra/validasi` | `ValidasiPage` | `agronomist`, `company_admin`, `super_admin` |
| `/mitra/konsultasi` | `KonsultasiPage` | `agronomist`, `company_admin`, `super_admin` |
| `/mitra/panen-logistik` | `PanenLogistikPage` | `agronomist`, `company_admin`, `super_admin` |
| `/mitra/staf` | `StafPage` | `company_admin`, `super_admin` |
| `/admin/mitra` | `AdminMitraPage` | `super_admin` |
| `/admin/audit` | `AdminAuditPage` | `super_admin` |

---

## 6. Alur Teknis Penting (Wajib Dipahami Tim Frontend)

### A. Autentikasi & Single-Flight Refresh Token Rotation (`src/lib/api/client.ts`)
Backend Laravel menerapkan **Refresh Token Rotation dengan deteksi reuse**.
- `access_token` berlaku **15 menit**; `refresh_token` berlaku 30 hari.
- Jika **2 request gagal `401` secara bersamaan** dan keduanya memanggil `POST /auth/refresh` dengan `refresh_token` yang sama, backend akan menganggap token bocor dan **mencabut seluruh keluarga sesi** (user ter-logout paksa).
- **Solusi yang sudah terpasang:** `client.ts` memakai *single-flight mutex* (`let refreshPromise`). Request `401` pertama menjalankan `/auth/refresh`, sementara request `401` lain yang datang bersamaan menunggu promise yang sama lalu mengulang request dengan `access_token` baru.
- **Aturan tim:** Selalu gunakan `apiClient` dari `src/lib/api/client.ts` (atau fungsi di `src/lib/api/endpoints.ts`). **Jangan pernah** memanggil `axios.post('/auth/refresh')` secara manual di komponen.

### B. Penanganan Error RFC 9457 (`src/lib/api/problem.ts`)
Backend mengembalikan format `application/problem+json`:
```json
{
  "type": "https://ecoagro.hub/errors/dose_locked",
  "title": "Dose Calculation Locked",
  "status": 409,
  "code": "dose_locked",
  "detail": "Perhitungan dosis dolomit dikunci karena pH tanah berasal dari estimasi atau belum tersedia."
}
```
Interceptor otomatis mengubah error Axios menjadi `ApiProblemError` dengan helper:
- `problem.isDoseLocked` (`status === 409 && code === 'dose_locked'`) → Tampilkan banner peringatan agronomi + tombol CTA membuka `<ManualPhModal />` (`POST /plots/{plot}/measurements`).
- `problem.isOfficerDoubleBooked` (`status === 409 && code === 'officer_double_booked'`) → Tampilkan pesan bentrok jadwal petugas ±2 jam di `/mitra/konsultasi`.
- `problem.status === 422 && problem.errors` → Petakan pesan validasi ke field form React Hook Form.

### C. Konvensi Identifier: `public_id` (UUID) vs `id` Numerik
Standar utama EcoAgro Hub adalah **`public_id` (UUID)**. Namun, perhatikan beberapa controller backend yang masih menggunakan parameter type-hint `int` di PHP (sudah ditangani otomatis di `src/lib/api/endpoints.ts`):
- **Menggunakan `public_id` (UUID):** `/plots/{plot}`, `/farms/{farm}`, `/partnerships/{partnership}`, `/devices/{device}`, `/alerts/{alert}`, `/cycles/{cycle}`, `/admin/formulas/{formula}`, `/uploads/{attachment}`, `/notifications/{notification}`, `/company/logistics-jobs/{job}`.
- **Menggunakan `id` numerik:**
  - `taskApi.list(plotId)`, `taskApi.create(plotId, ...)`, `taskApi.updateStatus(taskId, ...)`
  - `consultationApi.createConsultation(plotId, ...)`, `listMessages(consultationId)`, `sendMessage(consultationId, ...)`, `validateDiagnosis(messageId, ...)`
  - `visitApi.create({ land_plot_id: plotId, ... })`, `visitApi.update(visitId, ...)`

### D. Dual-Mode Switcher & Fallback Otomatis
- Tombol pill di header (`API (BMKG & NASA)` ⇄ `IoT Sensor`) memanggil `PATCH /api/v1/plots/{plot}/mode` dan meng-invalidate query `plots`, `plot-dashboard`, serta `decision-summary`.
- Jika `dashboard.fallback_active === true` (misalnya sensor IoT tidak mengirim data > 15 menit), banner amber otomatis muncul menampilkan sumber data fallback (`data_source`).
- Pada grafik historis (`/riwayat`), backend mengembalikan `api_comparison_available: false` untuk metrik `ph` karena API cuaca tidak mengukur pH tanah — UI otomatis menyembunyikan tombol pembanding API saat metrik `ph` dipilih.

### E. Upload Foto Daun 3 Langkah (Presigned) & AI Pra-Diagnosa
Di `KolaborasiPage.tsx`, saat petani mengirim foto daun (JPEG/PNG/WEBP, maks 8 MB):
1. `POST /api/v1/uploads/presign` → mendapatkan `attachment.public_id` & `upload_url`.
2. `PUT /api/v1/uploads/{attachment}/content` → mengunggah file gambar.
3. `POST /api/v1/uploads/{attachment}/confirm` → verifikasi ukuran, MIME, dan SHA-256 checksum di server.
4. `POST /api/v1/consultations/{consultation}/messages` → mengirim pesan beserta file & opsi `attach_sensor_snapshot: true`, memicu job `DiagnoseLeafImageJob` di backend.
5. Pesan menampilkan kartu **Pra-Diagnosa AI** dengan badge *"Menunggu Validasi Agronomis"* hingga agronomis menekan tombol **Validasi Diagnosa** di `/mitra/validasi`.

### F. Real-Time SSE (`src/lib/realtime/sse.ts`)
- `AppShell.tsx` membuka stream ke `GET /api/v1/stream` memakai `fetch()` ReadableStream agar bisa mengirim header `Authorization: Bearer <token>` (karena `EventSource` standar browser tidak mendukung custom header).
- Saat ada event masuk, `queryClient.invalidateQueries()` otomatis dipanggil untuk `notifications`, `alerts`, dan `plot-dashboard`.

---

## 7. Panduan Menambah Halaman / Fitur Baru (Untuk Tim)

1. **Cek Endpoint:** Baca [`../API-ENDPOINTS.md`](../API-ENDPOINTS.md) terlebih dahulu.
2. **Tambah Tipe:** Tambahkan interface request/response di [`src/types/api.ts`](src/types/api.ts).
3. **Tambah Fungsi API:** Tambahkan fungsi pemanggilan di [`src/lib/api/endpoints.ts`](src/lib/api/endpoints.ts) menggunakan `apiClient`.
4. **Buat Halaman:** Buat file komponen di `src/pages/` (atau subfolder `mitra/` / `admin/`). Gunakan `useQuery` / `useMutation` dari `@tanstack/react-query` dan `parseApiError` untuk toast error.
5. **Daftarkan Rute:** Tambahkan `lazy(() => import(...))` dan `<Route>` di [`src/App.tsx`](src/App.tsx) (bungkus `<RoleGuard>` jika khusus role tertentu).
6. **Tambah Menu Sidebar:** Tambahkan item navigasi di [`src/components/layout/AppShell.tsx`](src/components/layout/AppShell.tsx) serta label breadcrumb di `BREADCRUMB_MAP`.
7. **Verifikasi Sebelum Commit:**
   ```bash
   npm run check-types
   npm run build
   ```

---

## 8. Troubleshooting Umum

- **Error `Network Error` / gagal login:** Pastikan `php artisan serve` aktif di `http://127.0.0.1:8000` dan `VITE_API_BASE_URL` di `.env.local` sesuai. Jika baru mengubah `.env.local`, restart `npm run dev`.
- **Ter-logout otomatis ke `/login`:** Cek apakah `refresh_token` sudah kedaluwarsa atau database baru di-`migrate:fresh --seed`. Cukup login ulang lewat Quick Login Demo.
- **Peta Leaflet tidak muncul / tile abu-abu:** Pastikan koneksi internet tersedia untuk memuat tile Esri World Imagery / OpenStreetMap, dan pastikan `import 'leaflet/dist/leaflet.css'` tidak dihapus dari komponen peta.
- **Data Cuaca / Crop Match masih kosong di Dashboard:** Klik tombol **Sinkronkan** pada kartu Cuaca/Kalender atau **Hitung Crop Match Sekarang** pada kartu Rekomendasi Tanaman untuk memicu kalkulasi langsung ke backend.
