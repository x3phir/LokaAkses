# Dokumen Perancangan — LokaAkses (nama kerja)

MAGMA API Hackathon 2026 · Versi 0.1 (draft) · 10 Desember 2026

Paket ini berisi lima dokumen perancangan yang saling merujuk lewat ID.

| Berkas | Isi | Pemilik tunggal untuk |
|---|---|---|
| `01-PRD.md` | Product Requirements | Tujuan, peran, glosarium dan status kanonik, aturan bisnis `BR`, kebutuhan `FR`/`NFR`, asumsi dan pertanyaan terbuka `OQ` |
| `02-TRD.md` | Technical Requirements | Arsitektur dan keputusan `ADR`, stack dan lisensi, **parameter/konstanta**, integrasi MAGMA, algoritma, **kontrak API `API-xx`**, keamanan `SEC`, PWA, deployment |
| `03-ERD.md` | Entity Relationship | Tabel, kolom, enum persisten, constraint, indeks, retensi |
| `04-UserFlow.md` | User Flow | Urutan interaksi dan percabangan `UF-xx` |
| `05-Wireframe.md` | Wireframe | Layar `W-xx`, komponen `C-xx`, rute halaman, simbol status, teks antarmuka |

## Aturan agar tidak redundan dan tidak bertentangan

1. **Satu fakta, satu pemilik.** Dokumen lain hanya menyebut ID atau nama (mis. `FR-04`, `API-06`, `STALE_AFTER_MIN`), tidak menyalin isinya.
2. **Ubah di pemilik dulu**, lalu perbarui rujukan di dokumen lain.
3. Nilai parameter hanya ditulis di TRD §4; kode status hanya didefinisikan di PRD §5 (enum persisten di ERD §3).
4. Setelah mengubah dokumen, periksa kembali rujukan ID dan matriks keterlacakan pada README ini.

## Urutan baca yang disarankan
PRD → UserFlow → Wireframe → TRD → ERD.

## Matriks keterlacakan (dirawat manual; rujuk silang dengan kolom FR pada TRD §8)

| FR | Kebutuhan | Prio | Alur | Layar | API | Peran |
|---|---|---|---|---|---|---|
| FR-01 | Peta konektivitas: desa dengan Status Konektivitas, ruas… | P0 | UF-01 | W-01, W-02 | API-01, API-02, API-03, API-04 | Publik |
| FR-02 | Panel Data Resmi MAGMA (gunung api, gerakan tanah, gempa bumi) apa… | P0 | UF-03 | W-05 | API-08 | Publik |
| FR-03 | Pencarian desa/fasilitas dan pemusatan peta | P0 | UF-01 | W-01, W-02 | API-05 | Publik |
| FR-04 | Detail desa: status, penduduk estimasi, fasilitas terdekat, rute… | P0 | UF-01 | W-03 | API-06 | Publik |
| FR-05 | Cek Kerentanan Akses pra-bencana: daftar desa `SINGLE_ACCESS` dan… | P0 | UF-02 | W-04 | API-07 | Publik |
| FR-06 | Pilih Mode Tampilan (`confirmed` / `estimated`) | P0 | UF-01 | W-01, W-02, W-03 | API-02, API-03 | Publik |
| FR-07 | Login, logout, ganti kata sandi, pembatasan akses per peran | P0 | UF-04 | W-07 | API-09, API-10, API-11, API-12 | R+ |
| FR-08 | Kirim laporan jalan putus / jembatan ambles: lokasi (GPS atau… | P0 | UF-05 | W-08 | API-13, API-19 | R+ |
| FR-09 | Antrean offline: laporan disimpan lokal dan terkirim otomatis saat… | P0 | UF-05 | W-08, W-09 | API-13 | R+ |
| FR-10 | Riwayat laporan saya beserta statusnya | P1 | UF-06 | W-09 | API-14, API-19 | R+ |
| FR-11 | Rute logistik alternatif roda empat dari titik pengguna ke… | P1 | UF-07 | W-10 | API-05, API-15 | R+ |
| FR-12 | Verifikasi laporan: lihat lokasi dan foto, pilih ruas terkait,… | P0 | UF-08 | W-11, W-12 | API-16, API-17, API-18, API-19 | Koordinator |
| FR-13 | Tandai laporan `VERIFIED` sebagai dibuka kembali (`RESOLVED`) | P1 | UF-08 | W-12 | API-18 | Koordinator |
| FR-14 | Prioritas alat berat (What-If Recovery): urutan titik blokir… | P0 | UF-09 | W-13 | API-20 | Koordinator |
| FR-15 | Ekspor SitRep PDF wajib MVP; CSV target lanjutan | P0 (PDF); P1 (CSV) | UF-10 | W-14 | API-21 | Koordinator |
| FR-16 | Kelola Fasilitas Vital (dataset awal, tambah, ubah, nonaktifkan/aktifkan kembali) | P0 | UF-11 | W-15 | API-22, API-23, API-24, API-25 | Koordinator |
| FR-17 | Kelola akun Relawan (buat, nonaktifkan, reset kata sandi) | P1 | UF-04, UF-11 | W-07, W-16 | API-12, API-26, API-27, API-28 | Koordinator |
| FR-18 | Sinkronisasi terjadwal data MAGMA ke cache dan penyimpanan | P0 | UF-12 | — | — | Sistem |
| FR-19 | Indikator kesegaran data; data kedaluwarsa diberi label dan tidak… | P0 | UF-01, UF-03, UF-12 | W-01, W-02, W-03, W-05 | API-02, API-08 | Sistem |
| FR-20 | Halaman Tentang: atribusi, disclaimer, daftar lisensi komponen,… | P1 | UF-03 | W-06 | — | Publik |
| FR-21 | Log audit aksi Koordinator | P2 | UF-13 | W-17 | API-29 | Koordinator |

Catatan: FR-18 dijalankan penjadwal internal (tanpa API publik); FR-20 berupa halaman statis. API-30 (*health check*) bersifat operasional.

## Cara melihat diagram
Diagram Mermaid dirender oleh GitHub, GitLab, VS Code (ekstensi Markdown Preview Mermaid Support), dan sebagian besar penampil Markdown modern. Wireframe ASCII harus dibaca dengan font *monospace*.

---

## Panduan Aktivasi Aplikasi Web (Next.js + Supabase)

Prototipe awal (`index.html`, `ui-kit/`, `map/`) tetap dipertahankan sebagai referensi. Aplikasi produksi dikembangkan dengan Next.js App Router, React, Tailwind CSS, UI Stacks, dan Supabase (PostgreSQL/PostGIS, Auth, Storage privat).

### 1. Konfigurasi Environment

Salin `.env.example` menjadi `.env.local` dan isi variabel Supabase:

- `NEXT_PUBLIC_SUPABASE_URL` — URL project Supabase Anda.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Publishable / anon key Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` — Service role key (hanya untuk server, **jangan** awali dengan `NEXT_PUBLIC_`).
- `NEXT_PUBLIC_TILE_URL` dan `NEXT_PUBLIC_TILE_ATTRIBUTION` — Opsional, default memakai tile OpenStreetMap.
- Basemap default submission adalah OpenStreetMap. Layer provider lain bersifat opt-in dan tidak diperlukan untuk alur inti.

### 2. Terapkan Skema Database & RLS

Jalankan file migrasi `supabase/migrations/202612100001_initial.sql` melalui Supabase CLI (`supabase db push`) atau SQL Editor di dashboard Supabase. Migrasi ini menyiapkan:

- Ekstensi PostGIS, tabel wilayah studi koridor Cisarua, jaringan jalan (`road_nodes`, `road_edges`), desa (`villages`), fasilitas vital (`vital_facilities`), laporan jalan (`road_reports`), snapshot MAGMA (`magma_snapshots`, `hazard_zones`), profil (`profiles`), dan `audit_logs`.
- Kebijakan RLS ketat serta fungsi RPC `graph_snapshot`, `submit_report`, `review_report`, dan `save_facility`.
- Bucket privat `report-photos` untuk penyimpanan foto laporan tanpa EXIF.

### 3. Buat Akun Koordinator Awal

Jalankan skrip operator (memerlukan `.env.local` berisi `NEXT_PUBLIC_SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`):

```powershell
npm.cmd run seed:admin -- --email koordinator@instansi.id --name "Koordinator Posko" --password "<sandi-minimal-12-karakter>"
```

Untuk akun koordinator yang sudah ada, password testing dapat diatur ulang dengan menambahkan `--reset-existing`.

Setelah masuk sebagai koordinator di `/masuk`, akun relawan dapat dibuat melalui halaman `/koordinator/akun`.

Untuk provisioning satu akun relawan langsung dari CLI:

```powershell
npm.cmd run seed:responder -- --email relawan@instansi.id --name "Relawan Lapangan" --password "<sandi-minimal-12-karakter>"
```

Akun relawan memakai role internal `responder` dan hanya dapat membuka route `/relawan/*`. Akun koordinator memakai role internal `admin` dan hanya dapat membuka route `/koordinator/*`. Keduanya tetap dapat mengakses area publik seperti peta, kerentanan, dan data resmi MAGMA.

### 4. Impor Dataset Wilayah & Integrasi MAGMA

- Tarik dataset jalan, desa/kelurahan, dan fasilitas kesehatan (RS & Puskesmas) untuk lima kecamatan koridor Cisarua dari OpenStreetMap (ODbL), lalu impor ke Supabase:

```powershell
node scripts/ingest/fetch-osm-cisarua.mjs --out data/cisarua-5kec-osm.json
node scripts/ingest/index.mjs --input data/cisarua-5kec-osm.json --dry-run
node scripts/ingest/index.mjs --input data/cisarua-5kec-osm.json
```

```powershell
npm.cmd run fetch:osm
 npm.cmd run ingest -- --input data/cisarua-5kec-osm.json --dry-run
 npm.cmd run ingest -- --input data/cisarua-5kec-osm.json
npm.cmd run enrich:bandung
npm.cmd run enrich:population
```

- Untuk pengujian lokal tanpa credential, tersedia data simulasi/dummy berlabel `[SIMULASI]`. Jangan gunakan data ini pada demo atau submission final; hapus sebelum deployment:

```powershell
npm.cmd run seed:magma-dummy
# Untuk menghapus data dummy sebelum beralih ke adapter resmi MAGMA:
npm.cmd run seed:magma-dummy -- --clear
```

Replay demo historis yang direkomendasikan tersedia di [docs/DEMO-REPLAY-SADANG-MEKAR.md](docs/DEMO-REPLAY-SADANG-MEKAR.md). Replay ini memisahkan konteks kejadian jalan historis, payload MAGMA historis (jika tersedia), dan laporan simulasi. Jangan menyajikan data replay sebagai kondisi real-time.

### 5. Menjalankan & Menguji Secara Lokal

```powershell
npm.cmd install
npm.cmd run test:logic
npm.cmd run dev
```

Endpoint pemeriksaan operasional tersedia di `/api/health`. Daftar komponen & lisensi tercatat di `docs/COMPONENTS.md`, dan catatan alat AI di `docs/AI-USAGE.md`.

