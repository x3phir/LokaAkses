# User Flow — LokaAkses (nama kerja)

Usulan alur titik temu dua tim tersedia di [Alur keputusan dan pengujian titik temu](docs/DEMO-TITIK-TEMU.md#alur-keputusan). UF-01 sampai UF-13 di bawah mendokumentasikan konsep pemulihan akses desa.

| | |
|---|---|
| Versi | 0.1 (draft) |
| Tanggal | 10 Desember 2026 |
| Merujuk | PRD (FR, status kanonik), TRD (API), Wireframe (layar W, komponen C) |

**Peran dokumen ini.** UserFlow adalah pemilik tunggal untuk **urutan interaksi, percabangan, dan penanganan kondisi khusus**. Setiap alur memuat baris `Ref` yang menunjuk ke FR (PRD), API (TRD), dan layar W (Wireframe). Isi kebutuhan, kontrak API, dan tata letak tidak diulang di sini.

Konvensi diagram: kotak = langkah pengguna/sistem, belah ketupat = keputusan, `API-xx` pada label = panggilan ke server. Komponen `C-01` (banner atribusi) selalu tampil pada layar yang memuat data kebencanaan (PRD BR-02), sehingga tidak digambar ulang pada tiap alur.

## Indeks Alur

| ID | Alur | Aktor |
|---|---|---|
| UF-01 | Melihat peta konektivitas dan detail desa | Publik |
| UF-02 | Cek kerentanan akses pra-bencana | Publik |
| UF-03 | Melihat Data Resmi MAGMA dan halaman Tentang | Publik |
| UF-04 | Masuk dan ganti kata sandi | Relawan, Koordinator |
| UF-05 | Mengirim laporan jalan putus (online dan offline) | Relawan, Koordinator |
| UF-06 | Melihat riwayat laporan sendiri | Relawan, Koordinator |
| UF-07 | Mencari rute logistik alternatif | Relawan, Koordinator |
| UF-08 | Verifikasi laporan dan menandai jalan dibuka kembali | Koordinator |
| UF-09 | Melihat prioritas alat berat (What-If Recovery) | Koordinator |
| UF-10 | Mengekspor SitRep | Koordinator |
| UF-11 | Mengelola fasilitas vital dan akun relawan | Koordinator |
| UF-12 | Sinkronisasi MAGMA dan penanganan data kedaluwarsa | Sistem |
| UF-13 | Melihat log audit | Koordinator |

---

## UF-01 Melihat peta konektivitas dan detail desa
**Aktor:** Publik · **Prasyarat:** tidak ada
**Ref:** FR-01, FR-03, FR-04, FR-06, FR-19 · API-01, API-02, API-03, API-04, API-05, API-06 · W-01, W-02, W-03

```mermaid
flowchart TD
  A["Buka beranda"] --> B["Muat kawasan graf API-01 dan<br/>data desa, ruas, fasilitas API-02/03/04"]
  B --> X{"API konektivitas mengembalikan calculation_unavailable?"}
  X -- ya --> Y["Pesan: perhitungan belum tersedia karena tidak ada Fasilitas Vital aktif yang terhubung ke jaringan"]
  X -- tidak --> C{"Data stale atau expired?"}
  C -- ya --> D["Banner C-01 menandai data tidak terkini atau zona MAGMA kedaluwarsa"]
  C -- tidak --> E["Banner C-01 normal"]
  D --> F["Peta tampil, Mode default confirmed"]
  E --> F
  F --> G{"Aksi pengguna"}
  G -- "ganti Mode" --> H["Muat ulang dengan mode=estimated<br/>hasil berlabel perkiraan"]
  H --> F
  G -- "filter wilayah administratif atau cari desa" --> I["API-05, pilih hasil"]
  G -- "ketuk desa" --> J["API-06"]
  I --> J
  J --> K["Tampil detail: status, selisih jarak dan waktu,<br/>ruas penyebab"]
  F -- "tiap CLIENT_POLL_SEC" --> B
```

**Kondisi khusus**
- Offline: Publik dapat membuka shell dan melihat data terakhir yang tersimpan dengan penanda offline serta label umur data. Peta seluruh wilayah tidak dijamin tersedia offline.
- Jika `calculation_unavailable` dengan `reason=no_usable_facility`, jangan tampilkan status konektivitas desa; tampilkan alasan dan arahkan Koordinator memeriksa Fasilitas Vital.
- Desa berstatus `UNKNOWN`: detail menjelaskan bahwa data jalan tidak terhubung, tanpa klaim kondisi lapangan.
- Pencarian tanpa hasil: pesan "tidak ditemukan", peta tidak berubah.

## UF-02 Cek kerentanan akses pra-bencana
**Aktor:** Publik · **Prasyarat:** tidak ada
**Ref:** FR-05 · API-07 · W-04

```mermaid
flowchart TD
  A["Buka Cek Kerentanan Akses"] --> B["Pilih Kawasan Graf dan filter administratif opsional"]
  B --> C["API-07"]
  C --> D["Daftar desa SINGLE_ACCESS diurutkan menurut penduduk, lalu dampak Fasilitas Vital: RSUD > puskesmas > posko; ruas kritis disorot"]
  D --> E{"Pilih desa"}
  E -- ya --> F["Sorot ruas kritis dan keterangan bukan prediksi bencana"]
  E -- tidak --> D
```

**Kondisi khusus:** layar ini tidak menampilkan Data Resmi MAGMA sehingga tidak memakai banner kesegaran, tetapi tetap memuat keterangan bahwa isinya bukan prediksi dan bukan kanal peringatan resmi.

## UF-03 Melihat Data Resmi MAGMA dan halaman Tentang
**Aktor:** Publik · **Prasyarat:** tidak ada
**Ref:** FR-02, FR-20, FR-19 · API-08 · W-05, W-06

```mermaid
flowchart TD
  A["Buka Data Resmi"] --> B["API-08"]
  B --> C["Tampilkan gunung api, gerakan tanah, gempa apa adanya + C-01"]
  C --> D{"Butuh informasi lisensi dan AI?"}
  D -- ya --> E["Buka Tentang: atribusi, lisensi, transparansi AI, privasi"]
  D -- tidak --> F["Selesai"]
```

**Kondisi khusus:** jika `upstream_unavailable` dan tidak ada cache, tampilkan pesan data belum tersedia (bukan halaman galat).

## UF-04 Masuk dan ganti kata sandi
**Aktor:** Relawan, Koordinator · **Prasyarat:** akun sudah dibuat Koordinator (UF-11)
**Ref:** FR-07, FR-17 · API-09, API-10, API-11, API-12 · W-07

```mermaid
flowchart TD
  A["Buka Masuk"] --> B["Isi email dan kata sandi"]
  B --> C["API-09"]
  C --> D{"Berhasil?"}
  D -- tidak --> E["Pesan galat generik"]
  E --> F{"Melebihi batas percobaan?"}
  F -- ya --> G["Tertahan sementara, rate_limited"]
  F -- tidak --> B
  D -- ya --> H{"must_change_password?"}
  H -- ya --> I["Ganti kata sandi API-12"]
  I --> J["API-11, arahkan sesuai peran"]
  H -- tidak --> J
  J -- Relawan --> K["Menu Relawan"]
  J -- Koordinator --> L["Menu Koordinator"]
```

**Kondisi khusus:** sesi berakhir (`unauthorized`) → kembali ke Masuk, lalu ke halaman semula. Keluar memanggil API-10.

## UF-05 Mengirim laporan jalan putus (online dan offline)
**Aktor:** Relawan, Koordinator · **Prasyarat:** sudah masuk (UF-04)
**Ref:** FR-08, FR-09 · API-13 · W-08, W-09

```mermaid
flowchart TD
  A["Buka Lapor"] --> B["Ambil lokasi GPS atau pilih di peta"]
  B --> C["Pilih kondisi akses (jalan terputus/jembatan rusak), isi deskripsi, foto opsional; penyebab tidak wajib"]
  C --> D{"Validasi klien lolos?"}
  D -- tidak --> C
  D -- ya --> E{"Online?"}
  E -- ya --> F["Kirim API-13"]
  F --> G{"Hasil"}
  G -- "201 atau 200" --> H["Status PENDING di Laporan Saya"]
  G -- "validation_error" --> C
  G -- "unauthorized" --> I["Simpan ke antrean dan minta masuk ulang"]
  E -- tidak --> J["Jika foto ada, kompres; simpan laporan ke antrean offline"]
  I --> J
  J --> K["Tampil di W-09 sebagai Menunggu kirim"]
  K --> L{"Koneksi pulih dan aplikasi berjalan?"}
  L -- ya --> F["Kirim otomatis API-13"]
  L -- tidak --> M["Jika browser tidak mendukung Background Sync, kirim otomatis saat aplikasi dibuka kembali; tombol Kirim sekarang tetap tersedia"]
  M --> F
```

**Kondisi khusus**
- Antrean penuh (`OFFLINE_QUEUE_MAX`): pengguna diminta mengirim dulu sebelum menambah laporan.
- Foto tidak wajib; jika disertakan, disimpan bersama laporan.
- Pengiriman ulang dengan `client_uuid` sama tidak membuat duplikat (idempotensi API-13).
- Tidak ada ruas dekat lokasi: laporan tetap diterima; Koordinator memilih ruas pada UF-08.

## UF-06 Melihat riwayat laporan sendiri
**Aktor:** Relawan, Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-10 · API-14, API-19 · W-09

```mermaid
flowchart TD
  A["Buka Laporan Saya"] --> B["API-14"]
  B --> C["Daftar laporan + status + antrean offline"]
  C --> D{"Ketuk laporan"}
  D --> E["Detail, foto via API-19, catatan penolakan bila ada"]
```

## UF-07 Mencari rute logistik alternatif
**Aktor:** Relawan, Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-11 · API-15, API-05 · W-10

```mermaid
flowchart TD
  A["Buka Rute Logistik"] --> B["Titik asal: GPS atau pilih di peta"]
  B --> C["Pilih tujuan desa atau fasilitas API-05"]
  C --> D["Pilih Mode"]
  D --> E["API-15"]
  E --> F{"Ada rute?"}
  F -- ya --> G["Tampil jalur, jarak, estimasi waktu,<br/>tanda jika rute normal terhalang"]
  F -- "no_route" --> H["Pesan: kendaraan roda empat tidak dapat masuk"]
```

## UF-08 Verifikasi laporan dan menandai jalan dibuka kembali
**Aktor:** Koordinator · **Prasyarat:** sudah masuk; ada laporan `PENDING` atau `VERIFIED`
**Ref:** FR-12, FR-13 · API-16, API-17, API-18, API-19 · W-11, W-12

```mermaid
flowchart TD
  A["Buka Antrean Verifikasi"] --> B["API-16, saring status"]
  B --> C["Pilih laporan"]
  C --> D["API-17 dan foto API-19"]
  D --> E{"Ruas terpilih?"}
  E -- "belum" --> F["Pilih dari kandidat ruas di peta"]
  F --> E
  E -- ya --> G{"Keputusan"}
  G -- setujui --> H["API-18 approve"]
  G -- tolak --> I["Isi catatan, API-18 reject"]
  H --> J["Status VERIFIED, overlay graf diperbarui,<br/>peta Mode confirmed berubah"]
  I --> K["Status REJECTED, relawan melihat catatan"]
  J --> L{"Nanti: jalan sudah dibuka"}
  L --> M["API-18 resolve, status RESOLVED"]
```

**Kondisi khusus:** `approve` ditolak server bila `edge_id` kosong (`validation_error`). Setiap aksi dicatat di log audit (UF-13).

## UF-09 Melihat prioritas alat berat
**Aktor:** Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-14 · API-20 · W-13

```mermaid
flowchart TD
  A["Buka Prioritas Alat Berat"] --> B["Pilih Kawasan Graf dan Mode"]
  B --> C["API-20"]
  C --> D{"API-20 calculation_unavailable?"}
  D -- ya --> E["Pesan: tidak ada Fasilitas Vital aktif yang terhubung ke jaringan"]
  D -- tidak --> F{"Ada blokir terkonfirmasi?"}
  F -- tidak --> G["Pesan: belum ada blokir terkonfirmasi"]
  F -- ya --> H{"Ada dampak akses terukur?"}
  H -- tidak --> I["Pesan: blokir ada, tetapi tidak ada dampak akses terukur untuk diprioritaskan"]
  H -- ya --> J["Urutan top-K: penduduk, desa, fasilitas (RSUD > puskesmas > posko), lalu pengurangan detour"]
  J --> K{"needs_joint_opening?"}
  K -- ya --> L["Tampil catatan: perlu membuka beberapa titik bersamaan"]
  K -- tidak --> M["Pilih rekomendasi untuk disorot di peta"]
```

## UF-10 Mengekspor SitRep
**Aktor:** Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-15 · API-21 · W-14

```mermaid
flowchart TD
  A["Buka Ekspor SitRep"] --> B["Pilih Kawasan Graf dan Mode; PDF wajib MVP"]
  B --> C["API-21: buat PDF SitRep"]
  C --> D{"Data stale atau expired?"}
  D -- ya --> E["PDF memuat peringatan kesegaran data"]
  D -- tidak --> F["PDF memuat atribusi lengkap"]
  E --> G["Unduh PDF SitRep"]
  F --> G
```

## UF-11 Mengelola fasilitas vital dan akun relawan
**Aktor:** Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-16, FR-17 · API-22, API-23, API-24, API-25, API-26, API-27, API-28 · W-15, W-16

```mermaid
flowchart TD
  A{"Menu"} -- Fasilitas --> B["API-22 daftar lintas kawasan; dataset awal sudah dimuat"]
  B --> C{"Aksi: Koordinator dapat memperbarui dataset awal"}
  C -- tambah --> D["Pilih wilayah administratif, API-23 snap ke graf gabungan"]
  C -- ubah --> E["API-24"]
  C -- nonaktifkan --> F["API-25"]
  D --> G["Konektivitas dihitung ulang"]
  E --> G
  F --> G
  A -- Akun --> H["API-26 daftar"]
  H --> I{"Aksi"}
  I -- "buat" --> J["API-27, tampilkan kata sandi sementara sekali"]
  I -- "nonaktifkan atau reset" --> K["API-28"]
```

**Kondisi khusus:** fasilitas yang gagal *snap* ditampilkan dengan peringatan dan tidak dipakai dalam perhitungan.

## UF-12 Sinkronisasi MAGMA dan penanganan data kedaluwarsa
**Aktor:** Sistem · **Prasyarat:** kredensial MAGMA terpasang di server
**Ref:** FR-18, FR-19 · API-08 · W-01 (komponen C-01, C-04)

```mermaid
flowchart TD
  A["Penjadwal tiap SYNC_INTERVAL_MIN"] --> B{"Token valid?"}
  B -- ya --> D["Ambil tiap endpoint_key dengan jeda"]
  B -- tidak --> C{"Sudah lewat MAGMA_LOGIN_MIN_INTERVAL_MIN?"}
  C -- ya --> C2["Login sekali, simpan token"]
  C2 --> D
  C -- tidak --> X["Mode terdegradasi, pakai cache"]
  D --> E{"Berhasil?"}
  E -- tidak --> X
  E -- ya --> F{"Payload berubah?"}
  F -- ya --> G["Snapshot baru, zona diturunkan, overlay graf naik versi"]
  F -- tidak --> H["Perbarui fetched_at saja"]
  X --> I{"Umur data"}
  I -- "lewat STALE_AFTER_MIN" --> J["Tampil label data tidak terkini"]
  I -- "lewat EXPIRE_AFTER_HOUR" --> K["Zona MAGMA tidak dipakai di Mode estimated"]
```

## UF-13 Melihat log audit
**Aktor:** Koordinator · **Prasyarat:** sudah masuk
**Ref:** FR-21 · API-29 · W-17

```mermaid
flowchart TD
  A["Buka Log Audit"] --> B["API-29"]
  B --> C["Daftar aksi: waktu, pelaku, aksi, objek"]
  C --> D{"Saring"}
  D --> B
```
