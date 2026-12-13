# Laporan E2E dan Kejelasan Flow LokaAkses

Tanggal pengujian: 13 Desember 2026

## Ruang lingkup

Pengujian dilakukan melalui route HTTP lokal, redirect autentikasi, validasi API, dan test logic yang tersedia. Flow yang membutuhkan akun Supabase nyata belum dapat dijalankan end-to-end penuh tanpa kredensial test.

## Hasil route publik

| Flow | Start | Aksi utama | Ending yang diharapkan | Hasil lokal |
|---|---|---|---|---|
| Peta publik | `/` atau `/peta` | Pilih mode, filter, buka desa | Status akses dan detail desa tampil; default terverifikasi | PASS — HTTP 200 |
| Kerentanan | `/kerentanan` | Pilih desa rentan | Ruas kritis dan alasan kerentanan tampil | PASS — HTTP 200 |
| Data MAGMA | `/data-resmi` | Buka panel data resmi | Data, sumber, kesegaran, dan disclaimer tampil | PASS — HTTP 200 |
| Tentang | `/tentang` | Buka metodologi | Peran, batasan, lisensi, dan integrasi dijelaskan | PASS — HTTP 200 |
| Offline publik | PWA setelah pernah dibuka | Putus koneksi | Shell dan data terakhir tampil dengan label offline | Implementasi tersedia; browser-offline belum dapat diotomasi pada runner ini |

## Hasil API publik

| Kasus | Hasil |
|---|---|
| Koordinat MAGMA tidak valid | PASS — HTTP 400 |
| Koordinat MAGMA valid | PASS — HTTP 200; source, fetched_at, source_updated_at, stale tampil |
| WMS dengan parameter invalid | PASS — HTTP 400 |
| `/api/data` tanpa login | PASS — HTTP 200 karena data publik |
| `/api/reports` tanpa login | PASS — HTTP 401 |
| `/api/sitrep` tanpa login | PASS — HTTP 401 |

## Hasil flow autentikasi

| Flow | Ending |
|---|---|
| Relawan membuka `/relawan/lapor` tanpa login | PASS — diarahkan ke `/masuk` |
| Koordinator membuka `/koordinator/verifikasi` tanpa login | PASS — diarahkan ke `/masuk` |
| Verifikasi laporan | Terbatas admin; route menggunakan otorisasi server |
| Ekspor SitRep | Terbatas admin; tanpa login ditolak |
| Foto laporan | Pemilik atau admin saja setelah perbaikan IDOR |
| Penyelesaian tugas inspeksi | Tugas harus ada, masih `OPEN`, dan region/ruas cocok |

## Test logic

`npm.cmd run test:logic` berhasil: 11 test lulus, meliputi freshness MAGMA, mode confirmed/estimated, Dijkstra, fasilitas tidak terhubung, zona kedaluwarsa, kerentanan desa, prioritas pemulihan, rute logistik, schema, CSV, ingestion, dan simplifikasi geometri.

## Flow tiap role

### Masyarakat

Start: buka peta publik.

Ending: mendapatkan status akses terverifikasi, desa terdampak, fasilitas vital terdekat, serta data MAGMA yang diberi sumber dan label kesegaran.

Manfaat: mengetahui apakah akses roda empat terganggu dan informasi resmi geologi yang relevan tanpa melihat laporan mentah yang belum diverifikasi.

### Relawan

Start: login lalu buka Lapor.

Ending sukses: laporan tersimpan sebagai `PENDING` dan masuk ke Laporan Saya; jika offline, laporan berada di antrean dan dikirim saat online.

Manfaat: melaporkan kondisi akses dari lapangan tanpa harus memiliki koneksi terus-menerus.

### Koordinator/BPBD

Start: login lalu buka antrean verifikasi.

Ending: laporan menjadi `VERIFIED`, `REJECTED`, atau `RESOLVED`; peta dan analisis prioritas diperbarui; SitRep dapat diekspor.

Manfaat: mengubah laporan lapangan menjadi data operasional dan menentukan urutan pembukaan akses berdasarkan dampak penduduk, desa, dan fasilitas vital.

## Gap yang masih membutuhkan pengujian dengan akun nyata

1. Login berhasil, ganti password pertama, logout, dan session expiry.
2. Upload foto, akses foto sebagai pemilik, dan penolakan akses sebagai pengguna lain.
3. Offline queue dengan koneksi diputus sebelum dan sesudah upload.
4. Verifikasi laporan oleh admin dan perubahan peta publik.
5. Pembuatan akun relawan, reset password, dan audit log.
6. PDF SitRep dengan snapshot MAGMA stale/expired.
7. WMS MAGMA dan fallback ketika upstream tidak tersedia.

Flow inti sudah memiliki ending yang terdefinisi. Pengujian akun nyata diperlukan untuk mengonfirmasi persistence Supabase, storage privat, dan transisi status lintas perangkat.
