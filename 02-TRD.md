# TRD — LokaAkses (nama kerja)

| | |
|---|---|
| Versi | 0.1 (draft) |
| Tanggal | 10 Desember 2026 |
| Merujuk | PRD 0.1 (BR, FR, NFR, status kanonik §5), ERD 0.1 (skema) |

**Peran dokumen ini.** TRD adalah pemilik tunggal untuk: arsitektur dan keputusan (ADR), stack dan lisensi (§3), **parameter dan konstanta** (§4), integrasi MAGMA (§5), pipeline graf (§6), algoritma (§7), **kontrak API `API-xx`** (§8), autentikasi (§9), unggahan (§10), keamanan (§11), PWA (§12), struktur repo dan env (§13), deployment (§14), pengujian dan dokumentasi wajib (§15–16).
Definisi tabel/kolom ada di ERD; status, aturan, dan kebutuhan ada di PRD. Dokumen ini tidak menyalinnya.

---

## 1. Arsitektur

```mermaid
flowchart LR
  U[Browser / PWA] -->|HTTPS| P[Caddy reverse proxy]
  P --> W[apps/web<br/>Next.js + Serwist]
  P --> A[apps/api<br/>Fastify]
  A --> D[(PostgreSQL 16 + PostGIS)]
  A --> V[(Valkey)]
  A --> F[(UPLOAD_DIR<br/>berkas foto)]
  A -. server-side saja .-> M[API MAGMA]
  A --- G[[Graph engine<br/>in-memory]]
  S[scripts/ingest<br/>sekali per study_area] --> D
  S --> T[(PMTiles per study_area)]
  W -. range request .-> T
```

Prinsip:
1. Semua pemanggilan API MAGMA dan semua rahasia berada di `apps/api` (NFR-04, NFR-05).
2. Graf jalan dibangun sekali ke PostGIS (offline), lalu dimuat ke memori proses API saat start. Tidak ada panggilan Overpass saat runtime.
3. Peta dasar berupa berkas PMTiles hasil ekstrak per kawasan graf, disajikan statis.
4. Satu instans API pada MVP; untuk lebih dari satu instans gunakan kanal pub/sub `graph:overlay-changed` di Valkey (§7.6).

## 2. Keputusan Arsitektur (ADR)

| ID | Keputusan | Alasan | Catatan terhadap Context Memory |
|---|---|---|---|
| ADR-01 | Dua aplikasi dalam satu monorepo: `web` (Next.js) dan `api` (Fastify) | Graf in-memory butuh proses panjang; Route Handlers Next.js tidak cocok sebagai pemilik state graf | Context Memory membolehkan keduanya; dipilih Fastify |
| ADR-02 | Cache dan sesi memakai **Valkey** (kompatibel protokol Redis, BSD-3-Clause) | Menghindari risiko lisensi non-OSI pada sebagian rilis Redis (BR-08, OQ-06) | Menggantikan "Redis" di Context Memory; klien Redis (`ioredis`) tetap dipakai |
| ADR-03 | Sesi *server-side* dengan cookie `HttpOnly`, disimpan di Valkey; bukan JWT | Mudah dicabut; tidak ada token di JavaScript | Context Memory: "JWT/Session"; dipilih Session |
| ADR-04 | Basemap = PMTiles (Protomaps) hasil ekstrak per kawasan graf, di-host sendiri | Tanpa ketergantungan layanan pihak ketiga; mendukung cache PWA | Menggantikan opsi OpenFreeMap |
| ADR-05 | Dijkstra multi-sumber **kustom** (binary heap) untuk klasifikasi seluruh wilayah; `ngraph.path` (A*) untuk rute satu pasang titik | `ngraph.path` tidak menyediakan multi-source Dijkstra | Memperjelas peran pustaka ngraph |
| ADR-06 | Gempa bumi hanya lapisan informasi; tidak membentuk zona dampak | Buffer dari magnitudo = penafsiran sendiri (BR-01); berubah bila OQ-02 diputuskan lain | Context Memory menyebut gempa sebagai pemicu; dibatasi lewat laporan terverifikasi |
| ADR-07 | Irisan zona–ruas dihitung oleh PostGIS (`ST_Intersects`) saat snapshot baru; hasilnya dimuat ke memori | Presisi geometri tanpa pustaka tambahan di runtime | — |
| ADR-08 | Graf tak berarah, bobot = `length_m`; waktu hanya estimasi dari kecepatan asumsi (§4) | Sederhana dan dapat dijelaskan | — |
| ADR-09 | Akun dibuat Koordinator (tanpa registrasi mandiri) | Mencegah akun palsu pengirim hoaks | — |

## 3. Stack dan Lisensi (BR-08, NFR-12)

Versi tepat dikunci oleh `package-lock.json` / `requirements.txt` dan disalin ke `docs/COMPONENTS.md` saat rilis (§16). Lisensi di bawah harus diverifikasi ulang terhadap berkas lisensi paket pada versi yang dikunci.

| Lapisan | Komponen | Peran | Lisensi |
|---|---|---|---|
| Web | Next.js, React | UI | MIT |
| Web | Tailwind CSS | Styling | MIT |
| Web | Serwist | PWA / service worker | MIT |
| Web | `idb` | Antrean offline (IndexedDB) | ISC |
| Peta | MapLibre GL JS | Render peta | BSD-3-Clause |
| Peta | PMTiles (protomaps) | Format tiles | BSD-3-Clause |
| Data peta | OpenStreetMap | Jalan dan basemap | ODbL (atribusi "© OpenStreetMap contributors") |
| API | Node.js, Fastify | Server | MIT |
| API | Zod | Validasi skema | MIT |
| API | `@fastify/helmet`, `@fastify/rate-limit`, `@fastify/multipart`, `@fastify/cookie` | Header keamanan, rate limit, unggahan, cookie | MIT |
| API | `argon2` (node-argon2) | Hash kata sandi | MIT |
| API | `ioredis` | Klien Valkey | MIT |
| API | `pg`, `node-pg-migrate` | Akses dan migrasi DB | MIT |
| API | `ngraph.graph`, `ngraph.path` | Struktur graf, A* | BSD-3-Clause, MIT |
| API | `rbush` | Indeks spasial in-memory | MIT |
| API | `sharp` | Re-encode foto, hapus EXIF | Apache-2.0 |
| API | `file-type` | Deteksi magic bytes | MIT |
| API | `pdfkit` | PDF SitRep | MIT |
| Ingest | Python, `pyosmium`, `shapely`, `psycopg` | Parsing PBF, geometri, DB | PSF, BSD-2-Clause, BSD-3-Clause, LGPL-3.0 |
| Data | PostgreSQL | Basis data | PostgreSQL License |
| Data | PostGIS | Ekstensi spasial | GPL-2.0-or-later |
| Data | Valkey | Cache dan sesi | BSD-3-Clause |
| Infra | Caddy | Reverse proxy + HTTPS otomatis | Apache-2.0 |
| Infra | Docker / Compose | Kontainer | Apache-2.0 |
| Font | Noto Sans | Font PDF dan UI | SIL OFL 1.1 |
| Audit | `npm audit`, `pip-audit` | Pemindaian dependensi | (alat bawaan npm), Apache-2.0 |

## 4. Parameter dan Konstanta (sumber tunggal)

Semua nilai default berikut dapat ditimpa variabel lingkungan bernama sama (§13). Dokumen lain hanya menyebut **nama**.

| Nama | Nilai default | Keterangan |
|---|---|---|
| `SYNC_INTERVAL_MIN` | 5 | Jarak antar siklus sinkronisasi MAGMA (FR-18) |
| `MAGMA_MIN_REQUEST_GAP_SEC` | 5 | Jeda antar panggilan MAGMA dalam satu siklus (aturan resmi: tidak < 3 detik) |
| `MAGMA_LOGIN_MIN_INTERVAL_MIN` | 60 | Jarak minimum antar login MAGMA (aturan resmi: maks. 1x/jam) |
| `STALE_AFTER_MIN` | 30 | Setelah ini data diberi label tidak terkini (`stale=true`) |
| `EXPIRE_AFTER_HOUR` | 6 | Setelah ini zona MAGMA dianggap kedaluwarsa dan tidak lagi dipakai pada Mode `estimated` (`expired=true`) |
| `SNAPSHOT_RETENTION_DAY` | 7 | Retensi `magma_snapshots` |
| `CHECK_AREA_RADIUS_M` | 500 | Radius buffer titik gerakan tanah menjadi `CHECK_AREA` (perlu konfirmasi OQ-01) |
| `SNAP_VILLAGE_MAX_M` | 2000 | Jarak snap maksimum desa/fasilitas/titik rute ke simpul jalan |
| `SNAP_REPORT_MAX_M` | 100 | Jarak snap maksimum laporan ke ruas jalan |
| `CLIENT_POLL_SEC` | 60 | Interval klien memuat ulang data dari API sendiri (≥ 3) |
| `WHATIF_TOP_K` | 5 | Jumlah rekomendasi What-If |
| `SESSION_TTL_HOUR` | 8 | Masa berlaku sesi |
| `LOGIN_MAX_ATTEMPT` | 5 | Percobaan login gagal per (IP, email) |
| `LOGIN_WINDOW_MIN` | 15 | Jendela pembatasan login |
| `RATE_LIMIT_PUBLIC_PER_MIN` | 120 | Permintaan per IP untuk endpoint Publik |
| `UPLOAD_MAX_MB` | 5 | Ukuran foto maksimum |
| `UPLOAD_MAX_MEGAPIXEL` | 25 | Batas piksel (anti *decompression bomb*) |
| `UPLOAD_ALLOWED_TYPE` | `image/jpeg`, `image/png`, `image/webp` | Berdasarkan magic bytes, bukan ekstensi |
| `PHOTO_MAX_EDGE_PX` | 1600 | Sisi terpanjang foto setelah re-encode |
| `REPORT_DESC_MAX_CHAR` | 500 | Panjang deskripsi laporan |
| `OFFLINE_QUEUE_MAX` | 20 | Laporan maksimum dalam antrean offline |
| `SPEED_KMH_trunk` | 60 | Kecepatan asumsi untuk estimasi waktu |
| `SPEED_KMH_primary` | 50 | idem |
| `SPEED_KMH_secondary` | 40 | idem |
| `SPEED_KMH_tertiary` | 30 | idem |
| `SPEED_KMH_unclassified` | 25 | idem |
| `SPEED_KMH_residential` | 20 | idem |
| `SOURCE_TEXT` | `MAGMA Indonesia, PVMBG` | Teks sumber (BR-02) |
| `DISCLAIMER_TEXT` | `Aplikasi ini bukan kanal peringatan resmi PVMBG.` | Teks disclaimer (BR-02) |

Kecepatan di atas adalah **asumsi estimasi**, bukan data resmi; UI selalu menyebut "estimasi waktu".

## 5. Integrasi API MAGMA

> Kontrak endpoint MAGMA belum diketahui (OQ-01). Bagian ini mendefinisikan **adapter internal**; pemetaan ke endpoint sebenarnya diisi setelah technical briefing 10 Des.

### 5.1 Adapter dan kunci data

| `endpoint_key` | Isi (internal) | Dipakai untuk |
|---|---|---|
| `volcano_status` | Status/tingkat aktivitas gunung api, koordinat, radius bahaya bila tersedia | Panel FR-02; zona `VOLCANO_RADIUS` |
| `ground_movement` | Informasi gerakan tanah (titik atau area, label potensi) | Panel FR-02; zona `GROUND_MOVEMENT` |
| `earthquake` | Kejadian gempa bumi terbaru | Panel FR-02 saja (ADR-06) |

Aturan normalisasi: field label/tingkat dari MAGMA disimpan sebagai `*_raw` dan **tidak pernah** dipetakan ulang atau diringkas (BR-01).

### 5.2 Token dan batas pemanggilan (NFR-05)
1. Token bearer disimpan di Valkey (`magma:token`) dengan TTL sesuai masa berlaku dari MAGMA.
2. Login hanya jika tidak ada token valid **dan** sudah lewat `MAGMA_LOGIN_MIN_INTERVAL_MIN` sejak login terakhir (`magma:last_login_at`). Penguncian dengan `SET NX` agar hanya satu proses yang login.
3. Jika token ditolak sebelum interval terpenuhi, **jangan** login ulang: sistem masuk mode terdegradasi dan menyajikan cache berlabel tidak terkini (NFR-15).
4. Antar panggilan dalam satu siklus diberi jeda `MAGMA_MIN_REQUEST_GAP_SEC`. Klien tidak pernah memanggil MAGMA; klien memuat ulang dari API sendiri tiap `CLIENT_POLL_SEC`.

### 5.3 Siklus sinkronisasi (FR-18)
Setiap `SYNC_INTERVAL_MIN` (kunci `SET NX` mencegah ganda):
1. Untuk tiap `endpoint_key`: ambil data → hitung `payload_hash`.
2. Jika hash sama dengan snapshot terakhir: perbarui hanya `fetched_at`/`expires_at`. Jika berbeda: insert `magma_snapshots` baru.
3. Jika snapshot `volcano_status` atau `ground_movement` baru: turunkan `hazard_zones` (tandai zona lama `is_active=false`), jalankan `ST_Intersects` zona aktif ↔ `road_edges`, simpan himpunan `hazardEdgeIds` per `study_area` ke memori dan Valkey, naikkan `overlayVersion` (§7.6).
4. Salin payload terbaru ke Valkey (`magma:latest:{endpoint_key}`) untuk dibaca API-08.
5. Hapus snapshot lebih tua dari `SNAPSHOT_RETENTION_DAY`.

### 5.4 Kesegaran data (BR-04, FR-19)
- `stale = (now − fetched_at) > STALE_AFTER_MIN`; `expired = (now − fetched_at) > EXPIRE_AFTER_HOUR`.
- `stale`: UI menampilkan peringatan menonjol "Data tidak terkini" dan waktu pembaruan terakhir; data tidak disajikan sebagai terkini.
- `expired`: zona MAGMA dikeluarkan dari perhitungan Mode `estimated` (hasil sama dengan `confirmed`) dan UI menyatakan "Zona MAGMA kedaluwarsa; tidak dipakai dalam perhitungan perkiraan".
- Klien menghitung ulang `stale`/`expired` dari `fetched_at` terhadap jam perangkat sehingga data cache offline tetap berlabel benar.

## 6. Pipeline Graf Jalan (sekali per `study_area`, `scripts/ingest/`)

1. Unduh atau ambil data OSM melalui Overpass, ekstrak ke gabungan batas administratif semua `regions` anggota `study_area` (MVP: Cisarua, Parongpong, Ngamprah, Padalarang, dan Lembang).
2. Filter `highway` ∈ {`trunk`, `primary`, `secondary`, `tertiary`, `unclassified`, `residential`}; varian `*_link` dipetakan ke kelas induk; buang `access=private|no`.
3. Bentuk simpul pada persimpangan dan ujung jalan; pecah menjadi ruas; hitung `length_m` secara geodesik. Jalan yang melintasi batas administratif dipotong untuk atribusi `region_id`, tetapi simpul batas dideduplikasi sehingga graf tetap tersambung lintas wilayah.
4. Kontraksi simpul berderajat 2 pada rantai dengan `highway_type` sama (geometri dipertahankan).
5. Muat desa dan penduduk dari dataset berlisensi jelas (OQ-03), serta Fasilitas Vital dari dataset awal berlisensi jelas (OQ-07); Koordinator dapat mengoreksi fasilitas setelah seed dimuat. *Snap* ke simpul terdekat dalam `SNAP_VILLAGE_MAX_M`; desa yang gagal diberi `nearest_node_id = NULL` (status `UNKNOWN`).
6. Tulis seluruh anggota graf ke PostGIS dalam satu transaksi; naikkan `study_areas.graph_version`.
7. Hitung kerentanan akses (§7.4) dan simpan ke kolom `villages`.
8. Ekstrak PMTiles basemap sesuai gabungan batas administratif.
9. Cetak laporan validasi: jumlah simpul/ruas, jumlah komponen terhubung, persentase desa ter-snap.

Pipeline bersifat region-agnostic: parameter masukan adalah kode `study_area`, kode-kode wilayah administratif anggota, geometri batas, dan berkas seed (NFR-13).

## 7. Graph Engine dan Algoritma

### 7.1 Struktur data
Saat start, API memuat `road_nodes`/`road_edges` seluruh `study_area` ke satu `ngraph.graph`, `Float64Array`/`Int32Array` untuk bobot dan adjacency pada Dijkstra, serta `rbush` untuk pencarian ruas terdekat dan filter bounding box. Batas administratif tidak memutus graf; graf tak berarah (ADR-08).

### 7.2 Himpunan ruas terblokir
- `B_confirmed` = ruas dengan laporan `VERIFIED` (bukan `RESOLVED`).
- `B_hazard` = `hazardEdgeIds` dari zona aktif non-`expired` (§5.3).
- Mode `confirmed`: blokir = `B_confirmed`. Mode `estimated`: blokir = `B_confirmed ∪ B_hazard`.
- Status ruas (PRD §5.2): `CONFIRMED_CUT` jika ∈ `B_confirmed`; `POTENTIALLY_IMPACTED` jika ∈ `B_hazard` dan bukan `CONFIRMED_CUT`; selain itu `NORMAL`.

### 7.3 Klasifikasi konektivitas (FR-01, FR-04, FR-06)
Misal F = simpul Fasilitas Vital aktif dari seluruh `regions` dalam `study_area` yang sama.
Hanya fasilitas `is_active=true` dengan `nearest_node_id` yang valid masuk ke F. Setiap `study_area` wajib memiliki setidaknya satu fasilitas seperti ini sebelum konektivitas dan What-If dipublikasikan. Jika syarat ini tidak terpenuhi (misalnya fasilitas terakhir di seluruh kawasan dinonaktifkan atau gagal *snap*), API konektivitas dan prioritas mengembalikan `calculation_unavailable` dengan alasan `no_usable_facility`; UI menyatakan perhitungan belum tersedia dan tidak melabeli desa sebagai `UNKNOWN` atau `ISOLATED`.
1. `dist0`, `pred0` = Dijkstra multi-sumber dari F pada graf penuh (baseline).
2. `dist1`, `pred1` = Dijkstra multi-sumber dari F pada graf tanpa blokir mode terpilih.
3. Untuk desa dengan simpul `n`: 
   - `nearest_node_id` NULL atau `dist0[n] = ∞` → `UNKNOWN`
   - `dist1[n] = ∞` → `ISOLATED`
   - `dist1[n] − dist0[n] > 1 m` → `DETOUR` (selisih jarak = `dist1 − dist0`; selisih waktu = estimasi dari kecepatan per `highway_type` sepanjang masing-masing jalur)
   - selain itu → `NORMAL`
4. Ruas penyebab pada FR-04 = ruas terblokir yang terdapat pada jalur baseline desa tersebut.
5. Fasilitas terdekat untuk detail desa adalah satu fasilitas aktif dengan jarak jaringan terpendek di antara semua jenis; tidak ada rute terpisah per jenis fasilitas.
6. Hasil di-cache di memori dengan kunci `(studyAreaId, mode, overlayVersion)`. API dapat memfilter fitur yang dikembalikan berdasarkan `regionId`, tetapi perhitungannya selalu memakai satu graf dan semua fasilitas dalam `study_area`. Target satu Dijkstra multi-sumber 50–150 ms pada graf gabungan (estimasi awal; dibenchmark hari ke-2, NFR-08).

### 7.4 Kerentanan akses pra-bencana (FR-05)
Dihitung offline saat ingestion dan setelah perubahan Fasilitas Vital:
1. Untuk tiap desa non-`UNKNOWN`, kumpulkan ruas pada jalur baseline-nya → himpunan kandidat `E_c`.
2. Untuk setiap `e ∈ E_c`: jalankan Dijkstra multi-sumber tanpa `e`; desa yang menjadi tak terjangkau memiliki `e` sebagai ruas kritis.
3. Untuk dampak fasilitas, `M(G)` adalah komponen graf dengan total `length_m` terbesar; bila seri, pilih komponen dengan node ID terkecil. `G0` adalah graf jalan penuh tanpa blokir. Fasilitas yang tidak berada di `M(G0)` tidak dihitung sebagai dampak baru. Untuk setiap ruas kritis, hitung fasilitas aktif yang berada di luar `M(G0 − e)`.
4. Desa dengan ≥ 1 ruas kritis → `SINGLE_ACCESS` (simpan `critical_edge_ids`); selainnya `REDUNDANT`. Dampak fasilitas per desa adalah himpunan unik fasilitas yang keluar dari komponen utama pada penghapusan satu atau lebih ruas kritis desa itu; satu fasilitas tidak dihitung ganda untuk desa yang sama.
5. API-07 mengurutkan desa berdasarkan `population_est` menurun (NULL dihitung 0 dan ditandai), lalu jumlah RSUD terdampak menurun, puskesmas menurun, posko menurun, dan nama desa alfabetis sebagai pemecah seri stabil. Respons menyertakan jumlah dampak per jenis fasilitas dan daftar ruas kritis.

### 7.5 Prioritas alat berat — What-If Recovery (FR-14)
- Kandidat `C` = ruas `CONFIRMED_CUT` saja. Zona MAGMA tidak bisa "dibuka kembali", sehingga pada Mode `estimated` ruas `B_hazard` tetap menjadi kendala tetap.
- Untuk dampak fasilitas, gunakan `M(G)` sebagaimana §7.4 pada graf efektif saat ini dan setelah kandidat dibuka. Perolehan fasilitas untuk kandidat `c` adalah fasilitas aktif yang masuk komponen utama setelah `c` dibuka dan sebelumnya berada di luar komponen utama. Bandingkan perolehan per jenis secara berjenjang RSUD, puskesmas, lalu posko.
- Iterasi `k = 1 … WHATIF_TOP_K` (greedy):
  1. Untuk tiap `c ∈ C`: buka `c`, jalankan §7.3, hitung perolehan.
  2. Urutan prioritas leksikografis: (a) total `population_est` desa yang keluar dari `ISOLATED` (NULL dihitung 0 dan ditandai), (b) jumlah desa keluar dari `ISOLATED`, (c) jumlah RSUD yang kembali terhubung ke komponen utama, (d) puskesmas, (e) posko, (f) pengurangan total jarak detour.
  3. Pilih terbaik, buka permanen untuk iterasi berikut; berhenti jika perolehan 0.
- Biaya ≈ `WHATIF_TOP_K × |C|` Dijkstra; hasil di-cache pada `(studyAreaId, mode, overlayVersion)`.
- **Keterbatasan (LIM-01):** greedy satu-titik tidak melihat desa yang baru pulih bila dua titik dibuka bersamaan. Bila semua perolehan tunggal 0 tetapi membuka seluruh `C` menghasilkan perolehan > 0, API-20 mengembalikan penanda `needs_joint_opening=true`.

### 7.6 Pembaruan overlay
Perubahan `B_confirmed` (API-18), Fasilitas Vital (API-23…25), atau snapshot baru menaikkan `overlayVersion` di memori dan menerbitkan `graph:overlay-changed`. Cache hasil lama otomatis tidak terpakai karena kunci berubah.

### 7.7 Rute logistik (FR-11)
A* (`ngraph.path`, heuristik haversine) pada graf tanpa blokir mode terpilih dari titik pengguna (di-snap dalam `SNAP_VILLAGE_MAX_M`) ke desa/fasilitas. Respons: geometri, jarak, estimasi waktu, dan `blocked_on_baseline` (apakah rute normal terhalang). Tanpa rute → galat `no_route`.

## 8. Kontrak API

Basis: `/api/v1`, JSON UTF-8. Peran: **Publik**, **R+** (Relawan dan Koordinator), **Koordinator**. Kolom FR adalah sumber rujukan matriks keterlacakan di README.

**Amplop `meta`** disertakan pada setiap respons yang memuat Data Resmi MAGMA atau hasil konektivitas:

```json
"meta": {
  "source": "MAGMA Indonesia, PVMBG",
  "source_updated_at": "2026-12-10T07:05:00Z",
  "fetched_at": "2026-12-10T07:10:12Z",
  "stale": false,
  "expired": false,
  "mode": "confirmed",
  "disclaimer": "Aplikasi ini bukan kanal peringatan resmi PVMBG."
}
```
Nilai `source` dan `disclaimer` berasal dari `SOURCE_TEXT` dan `DISCLAIMER_TEXT` (§4). `source_updated_at` dapat bernilai `null` bila MAGMA tidak menyediakan waktu pembaruan; dalam keadaan itu UI dan ekspor menampilkan "Waktu pembaruan sumber tidak tersedia". `fetched_at` tetap wajib diisi dan tidak boleh dipakai sebagai pengganti waktu pembaruan sumber.

**Format galat:** `{ "error": { "code": "...", "message": "..." } }`; kode: `validation_error`, `unauthorized`, `forbidden`, `not_found`, `photo_not_available`, `conflict`, `rate_limited`, `no_route`, `upstream_unavailable`, `calculation_unavailable` (`reason=no_usable_facility`).

| ID | Metode & path | Peran | FR | Ringkasan |
|---|---|---|---|---|
| API-01 | `GET /api/v1/study-areas` | Publik | FR-01 | Daftar kawasan graf + wilayah administratif anggota + bbox |
| API-02 | `GET /api/v1/study-areas/{studyAreaId}/connectivity?regionId=&mode=` | Publik | FR-01, FR-06, FR-19 | GeoJSON desa + status konektivitas; filter region opsional, hitung pada graf gabungan (+`meta`) |
| API-03 | `GET /api/v1/study-areas/{studyAreaId}/road-status?regionId=&mode=&bbox=` | Publik | FR-01, FR-06 | Ruas non-`NORMAL` (GeoJSON); filter region opsional (+`meta`) |
| API-04 | `GET /api/v1/study-areas/{studyAreaId}/facilities?regionId=` | Publik | FR-01 | Fasilitas Vital aktif pada kawasan atau filter wilayah administratif |
| API-05 | `GET /api/v1/study-areas/{studyAreaId}/search?q=&regionId=` | Publik | FR-03, FR-11 | Pencarian desa/fasilitas lintas kawasan atau filter wilayah (maks. 10) |
| API-06 | `GET /api/v1/villages/{villageId}?mode=` | Publik | FR-04 | Detail desa, satu fasilitas aktif terdekat lintas jenis, rute normal vs aktual, ruas penyebab (+`meta`) |
| API-07 | `GET /api/v1/study-areas/{studyAreaId}/vulnerability?regionId=` | Publik | FR-05 | Desa `SINGLE_ACCESS` + ruas kritis + jumlah fasilitas terdampak per jenis; urutan mengikuti §7.4 |
| API-08 | `GET /api/v1/magma/status` | Publik | FR-02, FR-19 | Data Resmi MAGMA verbatim + `meta` |
| API-09 | `POST /api/v1/auth/login` | Publik | FR-07 | Buat sesi; dibatasi `LOGIN_MAX_ATTEMPT`/`LOGIN_WINDOW_MIN` |
| API-10 | `POST /api/v1/auth/logout` | R+ | FR-07 | Akhiri sesi |
| API-11 | `GET /api/v1/auth/me` | R+ | FR-07 | Profil dan peran sesi |
| API-12 | `POST /api/v1/auth/change-password` | R+ | FR-07, FR-17 | Ganti kata sandi (wajib bila `must_change_password`) |
| API-13 | `POST /api/v1/reports` | R+ | FR-08, FR-09 | Kirim laporan (multipart; foto opsional); idempoten via `client_uuid` |
| API-14 | `GET /api/v1/reports/mine` | R+ | FR-10 | Riwayat laporan milik sendiri |
| API-15 | `GET /api/v1/routes/logistics?studyAreaId=&fromLat=&fromLng=&toType=&toId=&mode=` | R+ | FR-11 | Rute logistik alternatif lintas wilayah administratif |
| API-16 | `GET /api/v1/admin/reports?status=&regionId=` | Koordinator | FR-12 | Antrean laporan |
| API-17 | `GET /api/v1/admin/reports/{reportId}` | Koordinator | FR-12 | Detail + kandidat ruas (≤ 3 dalam `SNAP_REPORT_MAX_M`) |
| API-18 | `PATCH /api/v1/admin/reports/{reportId}` | Koordinator | FR-12, FR-13 | `action`: `approve` \| `reject` \| `resolve`; `edge_id` opsional; `review_note` (wajib untuk `reject`) |
| API-19 | `GET /api/v1/reports/{reportId}/photo` | Relawan (pemilik) / Koordinator | FR-08, FR-10, FR-12 | Foto terautentikasi |
| API-20 | `GET /api/v1/admin/recovery-priority?studyAreaId=&mode=` | Koordinator | FR-14 | Rekomendasi What-If pada graf gabungan (+`meta`, `needs_joint_opening`) |
| API-21 | `POST /api/v1/admin/sitrep/export` | Koordinator | FR-15 | PDF wajib MVP; CSV lanjutan. Body: `studyAreaId`, `mode`, `format` (`pdf`\|`csv`), `csvKind` (`villages`\|`blockages`\|`priority`) |
| API-22 | `GET /api/v1/admin/facilities?studyAreaId=&regionId=` | Koordinator | FR-16 | Semua fasilitas kawasan termasuk nonaktif; filter wilayah administratif opsional |
| API-23 | `POST /api/v1/admin/facilities` | Koordinator | FR-16 | Tambah fasilitas pada `regionId` anggota; server *snap* ke graf gabungan |
| API-24 | `PATCH /api/v1/admin/facilities/{facilityId}` | Koordinator | FR-16 | Ubah nama/jenis/lokasi atau aktifkan kembali fasilitas nonaktif |
| API-25 | `DELETE /api/v1/admin/facilities/{facilityId}` | Koordinator | FR-16 | Nonaktifkan fasilitas aktif (soft delete; idempoten) |
| API-26 | `GET /api/v1/admin/users` | Koordinator | FR-17 | Daftar akun |
| API-27 | `POST /api/v1/admin/users` | Koordinator | FR-17 | Buat akun Relawan (kata sandi sementara) |
| API-28 | `PATCH /api/v1/admin/users/{userId}` | Koordinator | FR-17 | Nonaktifkan / reset kata sandi |
| API-29 | `GET /api/v1/admin/audit-logs` | Koordinator | FR-21 | Log audit |
| API-30 | `GET /api/v1/health` | Publik | NFR-16 | Status minimal (tanpa detail internal) |

Catatan cakupan: FR-20 (Tentang) berupa halaman statis tanpa API; FR-18 dijalankan penjadwal internal (§5.3); API-30 bersifat operasional dan tidak memiliki alur pengguna.

Catatan perilaku:
- API-13: respons `201` untuk laporan baru; `client_uuid` yang sudah ada dari pemilik sama → `200` dengan laporan lama (tidak duplikat). Foto opsional; jika tidak disertakan, `photo_path` bernilai NULL; `captured_at` tetap mencatat waktu laporan dibuat di perangkat. Bila tidak ada ruas dalam `SNAP_REPORT_MAX_M`, `edge_id` kosong dan Koordinator wajib memilih ruas di API-18 sebelum `approve`.
- API-19 hanya tersedia bila laporan memiliki foto; tanpa foto, respons `404` dengan kode `photo_not_available`.
- API-18 `approve` mensyaratkan `edge_id` terisi; `resolve` hanya dari status `VERIFIED`. Setiap aksi menulis `audit_logs` dan menaikkan `overlayVersion`.
- API-24 mengubah atribut fasilitas (nama, jenis, lokasi) dan dapat mengaktifkan kembali fasilitas nonaktif dengan `is_active=true`; API-25 hanya menonaktifkan fasilitas aktif (`is_active=false`) secara idempoten. Keduanya tidak menghapus baris fasilitas.
- API-20 mengembalikan `population_recovered`, `villages_recovered`, `facilities_reconnected` (`HOSPITAL`, `PUSKESMAS`, `POSKO`), dan `detour_reduction_km` untuk setiap kandidat; fasilitas yang dihitung adalah yang kembali masuk ke `M(G)` setelah ruas dibuka.
- API-07 mengembalikan `critical_edge_ids` dan `facility_impact` (`HOSPITAL`, `PUSKESMAS`, `POSKO`) per desa; jumlah fasilitas adalah jumlah ID unik yang menjadi terpisah dari komponen utama pada penghapusan ruas kritis desa tersebut.
- API-21 PDF (wajib MVP) memuat waktu dan wilayah, ringkasan status desa, ruas putus terverifikasi, prioritas pembukaan beserta penduduk dan fasilitas yang pulih, serta blok atribusi `SOURCE_TEXT`, `source_updated_at`, `fetched_at`, status `stale`/`expired`, `DISCLAIMER_TEXT`, dan mode. CSV lanjutan: baris metadata diawali `#`; sel yang diawali `=`, `+`, `-`, `@` diberi awalan `'` (anti CSV injection). PDF memakai font Noto Sans.
- Tidak ada endpoint yang memicu pemanggilan MAGMA secara langsung (NG-07).

## 9. Autentikasi dan Otorisasi (NFR-02, BR-11)

- Kata sandi: `argon2id`; panjang minimal 12 karakter; kata sandi sementara dari API-27 wajib diganti (API-12).
- Sesi: cookie `__Host-sid` (`HttpOnly`, `Secure`, `SameSite=Lax`), isi sesi di Valkey, TTL `SESSION_TTL_HOUR`.
- CSRF: seluruh metode non-GET memeriksa header `Origin` dan token `X-CSRF-Token` (double-submit).
- Login: pesan galat generik; pembatasan `LOGIN_MAX_ATTEMPT` per `LOGIN_WINDOW_MIN` per (IP, email).
- Otorisasi per rute dari kolom "Peran" §8; kepemilikan objek diperiksa di sisi server (cegah IDOR), mis. API-14 dan API-19.
- Akun Koordinator awal dibuat lewat skrip `scripts/seed-admin`, bukan UI.

## 10. Pipeline Unggahan Foto (NFR-03, NFR-14)

1. Wajib sesi dan CSRF. Foto opsional; bila disertakan, maksimal satu berkas per laporan dengan batas `UPLOAD_MAX_MB`.
2. Deteksi tipe dari **magic bytes** (`file-type`), cocokkan dengan `UPLOAD_ALLOWED_TYPE`; abaikan ekstensi dan `Content-Type` klien.
3. `sharp`: batas `UPLOAD_MAX_MEGAPIXEL`, terapkan orientasi EXIF, ubah ukuran hingga `PHOTO_MAX_EDGE_PX`, *re-encode* ke WebP (metadata dibuang, termasuk GPS).
4. Simpan di `UPLOAD_DIR` (di luar direktori statis) dengan nama acak UUID.
5. Penyajian hanya via API-19 dengan `X-Content-Type-Options: nosniff` dan pemeriksaan kepemilikan.
6. Validasi geometri laporan: koordinat berada dalam bbox wilayah; `captured_at` wajib dan tidak lebih dari 5 menit di masa depan; `description` ≤ `REPORT_DESC_MAX_CHAR`.

## 11. Daftar Periksa Keamanan

| ID | Kontrol | Memenuhi |
|---|---|---|
| SEC-01 | HTTPS wajib, HSTS aktif | NFR-01 |
| SEC-02 | Rahasia hanya di variabel lingkungan; `.env.example` tanpa nilai asli; pemindaian rahasia di CI | NFR-04 |
| SEC-03 | Seluruh input divalidasi dengan Zod (body, query, params) | NFR-03 |
| SEC-04 | Pipeline unggahan §10 | NFR-03, NFR-14 |
| SEC-05 | Header keamanan lewat Helmet, CSP ketat (tanpa `unsafe-inline` skrip) | NFR-01 |
| SEC-06 | Rate limit: `RATE_LIMIT_PUBLIC_PER_MIN` dan pembatasan login | NFR-02 |
| SEC-07 | Autentikasi, CSRF, dan pemeriksaan kepemilikan §9 | NFR-02 |
| SEC-08 | Kueri DB berparameter; tidak ada SQL dari input | NFR-03 |
| SEC-09 | Anti CSV injection dan sanitasi keluaran PDF | NFR-03 |
| SEC-10 | Log audit untuk aksi Koordinator (tabel `audit_logs`) | NFR-02 |
| SEC-11 | `npm audit` dan `pip-audit` di CI; laporan disimpan di `docs/security/` | NFR-06 |
| SEC-12 | Foto dan laporan mentah tidak pernah dikembalikan ke Publik | NFR-14 |

## 12. PWA dan Offline (NFR-09)

- **Serwist:** *precache* shell aplikasi; PMTiles dilayani dengan strategi *cache-first* untuk *range request* pada tile yang sudah dibuka. Pengunduhan seluruh peta wilayah untuk penggunaan offline tidak diwajibkan.
- **GET data (API-02, 03, 04, 08):** *stale-while-revalidate*; `meta.fetched_at` dipertahankan sehingga label tidak terkini/kedaluwarsa dihitung klien (§5.4). Saat offline Publik melihat halaman dan data terakhir yang tersimpan dengan penanda "offline"; data baru memerlukan koneksi.
- **Antrean laporan:** IndexedDB via `idb`; maksimum `OFFLINE_QUEUE_MAX`; foto dikompres di klien sebelum disimpan; setiap entri memiliki `client_uuid`.
- **Pengiriman:** otomatis saat peristiwa `online` atau Background Sync bila tersedia; pada peramban tanpa Background Sync (mis. iOS Safari), kirim saat aplikasi dibuka dan sediakan tombol "Kirim sekarang". Idempotensi dijamin API-13.
- Server tetap memvalidasi ulang seluruh unggahan (§10).

## 13. Struktur Repositori dan Variabel Lingkungan

```
/
├─ apps/web/            Next.js + Serwist
├─ apps/api/            Fastify, graph engine, scheduler sinkronisasi
├─ packages/shared/     Skema Zod, enum, konstanta §4
├─ scripts/ingest/      Pipeline §6 (region-agnostic)
├─ scripts/seed-admin/  Pembuatan Koordinator awal
├─ db/migrations/
├─ infra/               docker-compose.yml, Caddyfile
├─ docs/                Dokumen ini + COMPONENTS.md, AI-USAGE.md, security/
└─ .env.example
```

`.env.example` memuat (tanpa nilai asli): `MAGMA_BASE_URL`, `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `DATABASE_URL`, `VALKEY_URL`, `SESSION_SECRET`, `UPLOAD_DIR`, `PUBLIC_BASE_URL`, `TILES_BASE_URL`, serta penimpa opsional untuk setiap nama pada §4.

## 14. Deployment dan Operasional

- Docker Compose pada satu VPS: `caddy`, `web`, `api`, `postgres` (PostGIS), `valkey`.
- Caddy mengurus sertifikat HTTPS otomatis (SEC-01); hanya port 80/443 terbuka.
- Log JSON terstruktur dari `api` (siklus sinkronisasi, keputusan token, hasil hitung) dan API-30 untuk *health check* (NFR-16).
- Cadangan `pg_dump` terjadwal (hanya untuk keperluan demo).

## 15. Strategi Pengujian

| Jenis | Cakupan |
|---|---|
| Unit | Dijkstra, klasifikasi §7.3, kerentanan §7.4, What-If §7.5 pada graf fixture kecil |
| Integrasi | Matriks RBAC seluruh API (§8), idempotensi API-13, aturan token MAGMA §5.2 dengan MAGMA tiruan |
| Keamanan | Unggahan *polyglot*/berkas palsu, IDOR API-14/19, CSRF, CSV injection, rate limit login |
| E2E | Alur UF-01, UF-04, UF-06, UF-07 (Playwright) |
| Benchmark | Dijkstra multi-sumber dan What-If pada graf wilayah; waktu muat peta dan respons API cache (NFR-07, NFR-08) |

## 16. Dokumentasi Wajib Penyerahan

| Berkas | Isi | Memenuhi |
|---|---|---|
| `docs/COMPONENTS.md` | Komponen + versi terkunci + lisensi (dari §3) | BR-08, NFR-12 |
| `docs/AI-USAGE.md` | Nama alat AI dan kegunaannya | BR-09 |
| `docs/security/` | Laporan `npm audit` / `pip-audit` | NFR-06 |
| `.env.example` | Variabel §13 | NFR-04 |
| `README.md` | Cara menjalankan, ingestion wilayah baru | NFR-13, BR-10 |
