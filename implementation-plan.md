# Implementation plan — LokaAkses

Stack keputusan pengguna: Next.js App Router + React + Tailwind + UI Stacks; Supabase Auth, Storage, PostgreSQL/PostGIS. Prototipe `index.html`, `ui-kit/`, dan `map/` tetap menjadi referensi.

## Cara kerja

- Kerjakan tugas berurutan berdasarkan dependensi. Tidak menjalankan testing otomatis, browser testing, atau build pada fase quick development ini sesuai permintaan pengguna.
- Status `implemented` berarti kode telah ditulis, bukan telah diuji atau diterapkan ke Supabase.
- Data kosong, belum terhubung, dan kegagalan harus terlihat jelas. Tidak ada bypass login, akun demo berotoritas, atau status bencana buatan.
- Data resmi MAGMA tetap verbatim, teratribusi, dan terpisah dari konektivitas.

## Task

| ID | Task | Dependensi | Hasil | Status |
|---|---|---|---|---|
| DEV-01 | Fondasi Next.js, UI Stacks, konfigurasi aplikasi | — | App Router, registry, komponen resmi, env template | implemented |
| DEV-02 | Skema Supabase dan kebijakan akses | DEV-01 | Migration PostgreSQL/PostGIS, profiles, graph, laporan, audit, bucket privat, RPC | implemented |
| DEV-03 | Autentikasi dan otorisasi | DEV-02 | Login/logout, ganti sandi, guard server, refresh cookie | implemented |
| DEV-04 | Peta konektivitas dan detail desa | DEV-02 | Peta interaktif, pencarian, filter, layer, mode, Dijkstra dan status turunan | implemented |
| DEV-05 | Pelaporan relawan | DEV-03 | Form lokasi/foto, upload privat, idempotensi, antrean IndexedDB, riwayat | implemented |
| DEV-06 | Verifikasi koordinator | DEV-05 | Antrean, foto privat, pilih ruas, setuju/tolak/buka kembali, audit | implemented |
| DEV-07 | Fasilitas dan akun relawan | DEV-03 | CRUD fasilitas, snapping, buat/nonaktifkan/reset akun | implemented |
| DEV-08 | Analisis akses | DEV-04, DEV-06 | Kerentanan, rute graf menghindari blokir, prioritas greedy + simulasi What-If | implemented |
| DEV-09 | Data resmi dan ekspor | DEV-04, DEV-08 | Pembacaan snapshot MAGMA dengan kesegaran, PDF SitRep, audit | implemented |
| DEV-10 | Offline, dokumentasi, aktivasi | seluruh task | Shell offline (`sw.js`, `manifest.ts`), dokumentasi setup/import, lisensi komponen, health check | implemented |

## Perubahan arsitektur dari TRD 0.1

- Next.js Route Handlers menggantikan Fastify pada implementasi awal. Perhitungan graf bersifat request-scoped; tidak mengandalkan state proses yang bertahan pada hosting serverless. Benchmark dan worker terpisah tetap pekerjaan berikutnya jika dataset besar.
- Supabase Auth menggantikan tabel password dan sesi Valkey. `public.profiles` merujuk `auth.users`; peran tidak diambil dari metadata yang dapat diedit pengguna. RLS dan RPC melindungi operasi langsung ke database.
- Supabase Storage bucket privat menggantikan UPLOAD_DIR; server memvalidasi, mengecilkan, dan re-encode foto tanpa EXIF.
- Peta awal memakai Leaflet dan tile OSM sesuai prototipe. PMTiles dan basemap tambahan belum diaktifkan; tidak ada unduhan tile massal/offline.
- Kontrak MAGMA masih OQ-01: jangan menebak endpoint, login, payload, atau geometri bahaya. Pembaca snapshot dapat berjalan lebih dahulu; adapter sinkronisasi produksi menunggu kontrak dan akses resmi.

## Prasyarat eksternal

1. Project Supabase, environment lokal, migration diterapkan, dan akun koordinator awal dibuat oleh operator.
2. Dataset graf, batas wilayah resmi, desa/penduduk dan fasilitas yang berlisensi jelas; import harus mendeklarasikan sumber. Jangan memakai titik contoh prototipe sebagai fakta operasional.
3. Kontrak serta kredensial API MAGMA, dan penjadwal server untuk sinkronisasi.
4. Testing, benchmark, audit dan deployment dilakukan pada fase berikutnya atas permintaan pengguna.
