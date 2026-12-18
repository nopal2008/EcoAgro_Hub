# EcoAgro Hub — Panduan Lengkap Per Card, Per Aksi, UI/UX, API & QA

Halo tim! Dokumen ini dibuat dengan bahasa santai dan langsung *to the point* supaya **UI/UX Designer, Frontend, Backend, dan QA Tester** sama-sama paham luar dalam: mulai dari istilah agronomi (pH, Target pH, 4 Jenis Tanah), fungsi tiap card & tombol (klik ini → apa yang terjadi → endpoint mana), perbandingan **Before & After**, sampai skenario QA testing.

---

## 1. Kamus Cepat Agronomi (Biar Semua Tim Nyambung)

### Apa itu pH Tanah?
**pH Tanah** adalah skala **0 – 14** yang mengukur tingkat keasaman atau kebasaan tanah:
- **pH < 5.5 (Asam — Merah):** Akar tanaman susah menyerap pupuk NPK (bisa terhambat hingga 40%) dan berisiko keracunan Aluminium. Solusinya: **pengapuran dolomit**.
- **pH 5.5 – 7.2 (Optimal — Hijau):** Kondisi paling nyaman buat tanaman pangan & hortikultura (jagung, kedelai, kacang tanah, cabai).
- **pH > 7.2 (Basa — Kuning):** Hara mikro (besi, seng) susah diserap; butuh penyesuaian bahan organik.

### Target pH itu buat apa?
**Target pH** (default `6.4`) adalah pH ideal yang ingin dicapai di blok lahan. Backend memakainya untuk menghitung selisih $\Delta\text{pH} = \text{Target pH} - \text{pH Aktual}$, lalu dikalikan **faktor jenis tanah** dan **luas hektare** agar keluar dosis kapur dolomit yang pas (`kg/Ha` & `total kg`).

### 4 Jenis Tanah di EcoAgro Hub & Karakteristiknya
| Jenis Tanah | Karakteristik Lapangan | Faktor Dolomit (per 1.0 pH) |
|---|---|---|
| **Lempung (`loam`)** | Campuran seimbang pasir, debu, liat. Paling subur, gembur, drainase ideal. | `125 kg/Ha` |
| **Liat (`clay`)** | Padat & lengket saat basah, tahan air kuat tapi drainase lambat; butuh kapur lebih banyak untuk menaikkan pH. | `150 kg/Ha` |
| **Berpasir (`sandy`)** | Porositas tinggi, air cepat meresap & cepat kering; daya sangga rendah sehingga dosis kapur lebih ringan. | `100 kg/Ha` |
| **Gambut (`peat`)** | Tinggi bahan organik, umumnya sangat asam; butuh dosis kapur lebih tinggi. | `150 kg/Ha` |

---

## 2. Bedah Dashboard Utama (`/dashboard`) — Per Card & Per Aksi

### A. Header Atas (`AppShell.tsx` — `04a_header_dualmode.png`)
- **Ikon Sidebar (Kiri):** Mengecilkan/melebarkan sidebar biar layar peta & tabel lebih lega.
- **Pill `API (BMKG & NASA)` ⇄ `IoT Sensor`:** Sekali klik langsung memanggil `PATCH /api/v1/plots/{plot}/mode` untuk mengganti sumber data blok aktif dan me-refresh seluruh kartu KPI.
- **Dropdown Blok Lahan:** Pindah blok aktif (`GET /api/v1/plots`), otomatis tersimpan di Zustand (`activePlotPublicId`) dan sinkron ke semua halaman.
- **Ikon Bulan/Matahari:** Ganti Light/Dark Mode (tersimpan di `localStorage`).
- **Lonceng Notifikasi:** Menampilkan notif terbaru (`GET /api/v1/notifications`), tombol tandai baca (`PATCH /notifications/{id}/read`), dan update live via SSE (`GET /api/v1/stream`).

### B. Baris 1 — 4 Kartu KPI (`04b_dashboard_kpi_before.png` → `04b_dashboard_kpi_after.png`)
1. **Cuaca & Angin:** Klik **Sinkronkan** / ikon ↻ → memanggil `POST /api/v1/plots/{plot}/sync-weather` untuk menarik suhu (°C), kecepatan angin, arah kompas, dan prakiraan 48 jam terbaru dari BMKG/Open-Meteo.
2. **pH Tanah & Air (`PhGauge.tsx`):** Menampilkan gauge pH dengan titik penunjuk presisi pada busur warna. Jika `dose_locked = true`, muncul badge merah + tombol **Input pH Manual** (`POST /api/v1/plots/{plot}/measurements`) yang membuka kunci kalkulator dolomit selama 14 hari.
3. **Tingkat Risiko:** Info status risiko blok (`Optimal`/`Sedang`/`Kritis`) & jumlah peringatan terbuka; klik **Kelola ↗** untuk membuka `/peta`.
4. **Kolaborasi Mitra:** Nama PT Pertanian, jadwal kunjungan terdekat (`GET /api/v1/visits`), jumlah tugas aktif; klik **Chat ↗** untuk ke `/kolaborasi`.

### C. Baris 2 — Peta Interaktif & Panduan Aksi (`04c_dashboard_map_collab.png`)
- **Klik Poligon Blok di Peta:** Muncul popup detail luas & risiko sekaligus menjadikan blok itu aktif.
- **Klik `Satelit` / `Peta OSM`:** Ganti tampilan antara citra satelit Esri dan peta jalan OpenStreetMap.
- **Klik Filter (`pH`, `Kelembaban`, `Angin`, `Hujan`):** Memfokuskan parameter pemantauan pada peta.
- **Centang Checkbox Action Checklist:** Mengubah status tugas (`PATCH /api/v1/tasks/{task}/status`) dengan 3 lapis info (*Kondisi*, *Dampak*, *Aksi*).
- **Klik `Ajukan Kunjungan Lapangan PT Pertanian`:** Membuka modal `POST /api/v1/visits` untuk meminta agronomis datang ke lahan.

### D. Baris 3 — Rekomendasi Tanaman & Chart Kalender Aksi Musiman (`04d_dashboard_crop_calendar_before.png` → `04d_dashboard_crop_calendar_after.png`)
- **Maksud Chart Kalender Aksi Musiman:**
  - **Stepper 4 Fase (`Olah Tanah → Penanaman → Perawatan → Panen`):** Bar hijau = selesai, kuning = sedang berjalan, abu-abu = berikutnya.
  - **Grafik Area Biru:** Prakiraan **peluang hujan (0–100%)** untuk 48 jam ke depan (sumbu X = `+0j`, `+3j`, `+6j`, dst.; sumbu Y = `%` hujan). Fungsinya agar petani tahu kapan aman menyemprot atau menabur kapur sebelum hujan turun.
- **Klik `Hitung Crop Match Sekarang`:** Memanggil `POST /api/v1/plots/{plot}/calculations/crop_match` dan langsung menampilkan 3 komoditas paling cocok beserta `% Cocok` & rentang pH.

---

## 3. Bedah Halaman Peta & Alerts (`/peta` — `05_peta_full.png`)

### A. Simpan Blok Lahan Baru
1. Klik ikon **Persegi** atau **Poligon** di toolbar kiri atas peta, lalu gambar batas lahan di citra satelit.
2. Pilih **Kebun**, isi **Nama Blok**, pilih **Jenis Tanah**, dan isi **Target pH**.
3. Klik **Simpan Poligon Blok ke Server** (`POST /api/v1/farms/{farm}/plots`) → backend memvalidasi poligon (ring tertutup, di wilayah Indonesia, bebas saling potong, maks 500 Ha) dan menghitung luas hektare geodesik otomatis.

### B. Daftar Peringatan (Alerts) — 4 Tab Filter & Aksi Before → After
- **Tab `Aktif` (`open`):** Alert baru yang belum disentuh (`05a_alerts_before_aktif.png`).
- **Tab `Diketahui` (`acknowledged`):** Alert yang sudah dikonfirmasi lewat tombol **Acknowledge** (`POST /alerts/{alert}/acknowledge`) — artinya *"sudah tahu, lagi dikerjakan di lapangan"* (`05b_alerts_after_ack.png`).
- **Tab `Selesai` (`resolved`):** Alert yang sudah tuntas lewat tombol **Resolve** (`POST /alerts/{alert}/resolve`) — backend sekaligus **menghitung ulang `risk_status` blok** (`05c_alerts_after_resolve.png`).
- **Tab `Semua`:** Gabungan seluruh riwayat alert dari ketiga status di atas.

---

## 4. Halaman Lainnya (Ringkas Per Aksi)
- **`/rekomendasi` (`06_rekomendasi_after_calc.png`):** Klik *Hitung Dosis Dolomit*, *Evaluasi Spray Window 48 Jam*, *Jalankan Crop Match*, *Hitung Neraca Air*, atau *Proyeksi Panen* → hasil tampil dalam kartu ringkasan rapi + dropdown *Lihat detail teknis (JSON)*.
- **`/kalender` (`08_kalender_before.png` → `08b_kalender_after.png`):** Klik *Mulai Siklus Tanam* (`POST /plots/{plot}/cycles`), klik *Pindah ke [Fase]* (`PATCH /cycles/{cycle}/phase`), atau catat hasil panen & klik *Selesaikan Siklus*.
- **`/kolaborasi`:** Ajukan kemitraan, toggle switch **Consent Berbagi Data** (`PUT /partnerships/{id}/consent`), tautkan blok, buat chat + upload foto daun 3 langkah (`presign → PUT → confirm`), dan kelola kunjungan.
- **`/riwayat` & `/pengaturan`:** Grafik Recharts IoT vs API, tombol **Unduh CSV**, registrasi device IoT (modal *copy-once token*), rotasi/kalibrasi/cabut device, riwayat pH manual, serta edit profil & *quiet hours* notifikasi.
- **Portal Mitra (`/mitra/*`) & Super Admin (`/admin/*`):** Command Center (filter ketat consent aktif), Pusat Validasi HITL (AI Daun, Tugas Dosis, Versi Formula), Konsultasi & Jadwal Kunjungan (guard bentrok ±2 jam), Panen & Logistik, Undang Staf, Verifikasi Mitra, Integration Runs, dan Audit Logs append-only.
