# Script & Flow Demo LokaAkses — Versi Audit Implementasi

Status: diperbarui setelah audit route dan komponen aplikasi  
Durasi target: 3–4 menit  
Bahasa: Indonesia  
Format: screen recording/Pagecast + voice-over

## Prasyarat demo

- Dataset jalan, desa, fasilitas vital, dan snapshot MAGMA tersedia.
- Ada minimal satu laporan relawan berstatus `PENDING`.
- Ada akun relawan aktif dan akun koordinator posko aktif.
- Ada minimal satu kandidat ruas pemeriksaan dan, bila ingin menampilkan prioritas, minimal satu laporan terverifikasi yang berdampak.
- Jika data MAGMA belum tersinkron atau snapshot kedaluwarsa, tampilkan status tersebut apa adanya. Jangan menyebut data sebagai real-time.
- Siapkan foto contoh berukuran maksimal 5 MB bila ingin mendemonstrasikan lampiran.

## Flow ringkas

```text
Publik: Peta → pilih desa → detail konektivitas
     ├→ mode Terkonfirmasi / Perkiraan
     ├→ Kerentanan akses
     └→ Data resmi MAGMA → detail → ruas sekitar / tugas pemeriksaan

Relawan: Masuk → Daftar pemeriksaan → pilih tugas → catat kondisi + lokasi + foto opsional
     └→ kirim online atau simpan ke antrean offline → Laporan saya

Koordinator: Masuk → Verifikasi laporan → pilih laporan → pilih ruas wajib → setujui/tolak
     └→ Peta terkonfirmasi diperbarui → Prioritas pemulihan → What-If
     └→ Ekspor SitRep PDF/CSV
```

## 1. Pembuka — 0:00–0:20

**Tampilan:** `/` lalu klik **Jelajahi peta** atau **Buka aplikasi**.

**Narasi:**

> Saat akses wilayah terganggu, posko perlu memahami desa mana yang terdampak, fasilitas vital mana yang sulit dijangkau, dan ruas mana yang layak diprioritaskan untuk diperiksa atau dipulihkan. LokaAkses menggabungkan peta konektivitas, data resmi MAGMA, pemeriksaan lapangan, dan analisis prioritas dalam satu ruang kerja.

## 2. Peta konektivitas — 0:20–0:55

**Route:** `/peta`

**Aksi layar:**

1. Tampilkan peta Koridor Cisarua, legenda, dan ringkasan wilayah.
2. Tunjukkan mode **Terkonfirmasi** sebagai mode default.
3. Pilih desa terdampak pada peta atau daftar.
4. Tampilkan detail desa.
5. Alihkan ke mode **Perkiraan** bila ada hazard aktif.

**Narasi:**

> Peta konektivitas menghitung akses desa ke fasilitas vital melalui jaringan jalan. Pada mode Terkonfirmasi, hanya laporan jalan yang sudah diverifikasi koordinator yang memengaruhi status konektivitas. Detail desa menampilkan status, estimasi penduduk, fasilitas terdekat, jarak normal, jarak saat ini, tambahan jarak memutar, dan ruas yang terkait.
>
> Mode Perkiraan menambahkan ruas yang beririsan dengan zona MAGMA aktif dan belum kedaluwarsa. Hasilnya adalah indikasi dampak untuk pemeriksaan, bukan konfirmasi bahwa jalan benar-benar tertutup.

## 3. Kerentanan akses — 0:55–1:15

**Route:** `/kerentanan`

**Aksi layar:**

1. Buka **Kerentanan akses**.
2. Cari atau pilih satu desa.
3. Tampilkan jumlah ruas kritis dan fasilitas terkait.
4. Buka **Periksa ruas kritis** jika tersedia.

**Narasi:**

> Halaman Kerentanan akses membantu menemukan desa yang bergantung pada satu ruas atau memiliki ruas kritis. Daftar ini merupakan analisis kerentanan jaringan, bukan status laporan lapangan. Dari sini koordinator atau relawan dapat menelusuri ruas kritis dan membuat tugas pemeriksaan ketika kandidat ruas tersedia.

## 4. Data resmi MAGMA — 1:15–1:40

**Route:** `/data-resmi`

**Aksi layar:**

1. Buka **Data resmi MAGMA**.
2. Pilih kategori **Gerakan Tanah**.
3. Pilih satu item untuk membuka detail.
4. Jika koordinat tersedia, buka **Lihat ruas di sekitar laporan** atau **Periksa ruas & dampak**.
5. Tampilkan indikator snapshot, waktu sumber, waktu pengambilan server, dan status kesegaran.

**Narasi:**

> Data resmi MAGMA ditampilkan sebagai salinan snapshot dari sumber PVMBG dan dipisahkan dari analitik LokaAkses. Kategori yang tersedia mencakup aktivitas gunung api, gerakan tanah, dan gempa bumi. Untuk laporan gerakan tanah dengan koordinat yang jelas, aplikasi dapat menampilkan ruas sekitar yang layak diperiksa. Hubungan ini tetap merupakan kandidat pemeriksaan; aplikasi tidak mengubahnya menjadi status jalan tertutup secara otomatis.

## 5. Pemeriksaan dan laporan relawan — 1:40–2:20

**Akun:** relawan lapangan  
**Route:** `/relawan/pemeriksaan`, lalu `/relawan/lapor`

**Aksi layar:**

1. Masuk menggunakan akun relawan.
2. Buka **Daftar pemeriksaan**.
3. Pilih tugas berstatus terbuka dan tampilkan detail kandidat ruas.
4. Buka formulir laporan dari tugas tersebut.
5. Isi wilayah, kondisi kendaraan roda empat, jenis gangguan bila akses terputus, catatan, lintang/bujur, dan foto opsional.
6. Kirim laporan.
7. Buka **Laporan saya** dan tampilkan status **Menunggu verifikasi**.

**Narasi:**

> Relawan memeriksa kandidat ruas dari daftar tugas, lalu mencatat fakta lapangan: kendaraan roda empat bisa lewat, akses terputus, atau lokasi belum bisa diperiksa. Untuk akses terputus, jenis gangguan seperti jalan tertutup atau jembatan rusak dapat dicatat. Foto bersifat opsional dan privat.
>
> Laporan baru tidak langsung mengubah peta publik. Laporan masuk dengan status menunggu verifikasi. Jika perangkat offline, hasil disimpan di antrean lokal dan dikirim otomatis ketika koneksi pulih.

## 6. Verifikasi koordinator — 2:20–2:55

**Akun:** koordinator posko  
**Route:** `/koordinator/verifikasi`

**Aksi layar:**

1. Keluar dari akun relawan dan masuk sebagai koordinator.
2. Buka **Verifikasi laporan**.
3. Pilih laporan **Menunggu verifikasi**.
4. Tampilkan lokasi, isi laporan, dan foto privat bila tersedia.
5. Pilih ruas jaringan jalan yang terdampak—ini wajib untuk verifikasi.
6. Isi catatan bila perlu, lalu pilih **Verifikasi** atau **Tolak**.
7. Bila laporan sudah diverifikasi, gunakan aksi **Tandai ruas sudah dibuka kembali** hanya bila kondisi lapangan memang sudah pulih.

**Narasi:**

> Koordinator memeriksa antrean laporan, bukti foto, lokasi, dan kandidat ruas. Untuk menyetujui laporan, ruas jaringan yang terdampak harus dipilih. Setelah disetujui, laporan menjadi terverifikasi dan dapat memengaruhi mode Terkonfirmasi pada peta. Penolakan dan pembukaan kembali adalah keputusan terpisah dan dicatat sebagai aktivitas koordinator.

## 7. Dampak dan prioritas pemulihan — 2:55–3:25

**Route:** `/koordinator/prioritas`

**Aksi layar:**

1. Kembali ke `/peta` dan tunjukkan perubahan pada mode Terkonfirmasi.
2. Buka **Prioritas pemulihan**.
3. Pilih satu ruas prioritas untuk menyorot dampaknya.
4. Buka **Simulasi What-If pembukaan ruas**.
5. Pilih satu atau beberapa ruas, tampilkan perubahan status desa, lalu reset simulasi.

**Narasi:**

> Setelah verifikasi, koordinator dapat melihat urutan prioritas pembukaan ruas. Sistem menghitung hingga lima ruas secara greedy berdasarkan estimasi penduduk yang pulih, jumlah desa, fasilitas vital yang kembali terhubung, dan pengurangan jarak memutar.
>
> What-If menguji pembukaan satu atau beberapa ruas terverifikasi secara simulasi. Perubahan pada desa terisolasi, terbatas, dan normal hanya berlaku di simulasi dan tidak mengubah laporan nyata di database.

## 8. Ekspor SitRep — 3:25–3:50

**Route:** `/koordinator/sitrep`

**Aksi layar:**

1. Buka **Ekspor SitRep**.
2. Tampilkan mode Terkonfirmasi atau Perkiraan yang sedang aktif.
3. Tampilkan isi ringkasan PDF.
4. Unduh PDF SitRep.
5. Opsional: pilih jenis tabel lanjutan dan unduh CSV.

**Narasi:**

> Koordinator dapat membuat SitRep dari kondisi database saat ini. PDF merangkum kondisi desa, ruas terverifikasi, prioritas pembukaan, status kesegaran MAGMA, atribusi sumber, dan penafian. Ekspor dicatat pada log audit. CSV tersedia sebagai ekspor lanjutan untuk ringkasan desa, ruas terputus, atau urutan prioritas.

## Penutup — 3:50–4:00

**Narasi:**

> LokaAkses membantu posko menjawab tiga pertanyaan: akses mana yang terganggu, siapa yang terdampak, dan pemeriksaan atau pemulihan mana yang perlu diprioritaskan. LokaAkses bukan kanal peringatan resmi dan tidak menggantikan verifikasi serta keputusan lapangan. Informasi kebencanaan resmi tetap merujuk kepada PVMBG dan MAGMA.

## Catatan akurasi untuk dokumentasi

- Gunakan istilah **koordinator posko** kepada pengguna, walaupun pemeriksaan role di kode menggunakan nilai `admin`.
- Jangan menjanjikan peta real-time; data aplikasi dapat berasal dari cache atau snapshot MAGMA yang stale/kedaluwarsa.
- Jangan mengatakan laporan relawan langsung memengaruhi peta. Status harus diverifikasi koordinator terlebih dahulu.
- Jangan mengatakan mode Perkiraan membuktikan jalan tertutup. Mode ini hanya memberi indikasi berbasis hazard aktif.
- Jangan mengatakan semua fitur dapat dibuka publik. Route `/koordinator/*` membutuhkan akun koordinator; route `/relawan/*` membutuhkan akun terautentikasi dan bukan akun yang masih wajib mengganti kata sandi.
- Jika dataset atau snapshot kosong, tampilkan empty state aplikasi dan jelaskan bahwa hasil belum tersedia; jangan mengarang angka, desa, ruas, atau laporan.
- Foto laporan bersifat privat; jangan tampilkan URL penyimpanan atau identitas pelapor dalam rekaman publik.

