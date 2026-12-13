# Dokumentasi LokaAkses untuk Beginner

LokaAkses adalah aplikasi web untuk melihat konektivitas wilayah, memahami konteks kebencanaan, melaporkan kondisi jalan, dan membantu koordinator menentukan prioritas pemulihan akses.

Dokumen ini menjelaskan cara mencoba aplikasi dari awal sampai akhir. Istilah **relawan** digunakan untuk pengguna lapangan, sedangkan **koordinator** digunakan untuk pengelola posko.

## 1. Gambaran singkat alur aplikasi

```text
Pengunjung membuka peta
        ↓
Relawan memilih lokasi dan mengirim laporan
        ↓
Koordinator meninjau serta memverifikasi laporan
        ↓
Data terverifikasi menjadi dasar prioritas dan koordinasi pemulihan
```

## 2. Menjalankan aplikasi di komputer

### Prasyarat

- Node.js dan npm sudah terpasang.
- Project Supabase tersedia.
- Repository sudah di-clone.

```bash
git clone https://github.com/x3phir/LokaAkses.git
cd LokaAkses
npm install
```

Salin konfigurasi contoh ke file lokal:

```bash
copy .env.example .env.local
```

Isi nilai Supabase pada `.env.local`. Jangan mengunggah `.env.local` ke GitHub. `SUPABASE_SERVICE_ROLE_KEY` hanya boleh digunakan di server dan tidak boleh diberi awalan `NEXT_PUBLIC_`.

Jalankan aplikasi:

```bash
npm run dev
```

Buka `http://localhost:3000` di browser.

## 3. Peran pengguna dan hak akses

| Peran | Kegunaan utama | Contoh halaman |
|---|---|---|
| Pengunjung | Melihat peta dan informasi wilayah tanpa login | `/`, `/peta`, `/desa`, `/kerentanan`, `/data-resmi` |
| Relawan | Mengirim laporan lapangan, melihat laporan sendiri, dan mengerjakan pemeriksaan | `/relawan/pemeriksaan`, `/relawan/lapor`, `/relawan/laporan-saya`, `/lapor` |
| Koordinator | Memverifikasi laporan serta mengelola prioritas, fasilitas, sitrep, audit, dan akun | `/koordinator/verifikasi`, `/koordinator/prioritas`, `/koordinator/fasilitas`, `/koordinator/sitrep`, `/koordinator/akun` |

Jika pengguna mencoba membuka halaman yang bukan milik rolenya, aplikasi akan mengarahkan ke halaman akses ditolak. Login berhasil tidak otomatis memberikan seluruh hak akses; hak akses tetap mengikuti role akun.

## 4. Akun testing

Gunakan akun testing yang dibagikan secara privat oleh pemilik project atau koordinator. Password tidak dicantumkan di repository agar tidak masuk ke source code dan riwayat Git.

Jika akun belum tersedia di Supabase, gunakan script provisioning setelah `.env.local` terisi. Masukkan password melalui terminal atau environment variable lokal, bukan ke file yang di-commit:

```bash
npm run seed:admin -- --email <email-koordinator> --name "Koordinator Posko" --password "<password-lokal>"
npm run seed:responder -- --email <email-relawan> --name "Relawan Lapangan" --password "<password-lokal>"
```

Password yang pernah dibagikan di versi repository sebelumnya harus dianggap sudah tidak aman dan diganti sebelum deployment atau pengumpulan final.

## 5. Panduan untuk pengunjung

1. Buka halaman utama.
2. Pilih **Buka Peta** atau buka `/peta`.
3. Peta dimulai di wilayah Kota Bandung. Gunakan tombol `+`, `−`, atau geser peta untuk berpindah lokasi.
4. Nyalakan layer yang dibutuhkan, misalnya desa, jalan, fasilitas vital, kerentanan, dan data kebencanaan.
5. Klik objek di peta untuk melihat informasi ringkasnya.
6. Gunakan `/desa` untuk melihat detail desa dan `/data-resmi` untuk memahami sumber data resmi.

Informasi MAGMA/PVMBG harus dibaca bersama label sumber, waktu pembaruan, dan penafian yang tampil di aplikasi. Hasil analitik LokaAkses bukan pengganti peringatan resmi.

## 6. Panduan untuk relawan

### Membuat laporan

1. Login menggunakan akun relawan.
2. Buka **Lapor** atau `/lapor`.
3. Klik langsung pada peta untuk memilih lokasi kejadian.
4. Tunggu sampai wilayah administratif terisi otomatis berdasarkan titik yang dipilih, termasuk provinsi, kota/kabupaten, kecamatan, dan desa jika tersedia.
5. Isi kondisi jalan, tingkat gangguan, deskripsi, dan data pendukung yang diminta.
6. Jika memiliki foto, unggah foto yang relevan. Hindari mengunggah data pribadi yang tidak diperlukan.
7. Periksa kembali lokasi dan isi laporan, lalu kirim.
8. Buka `/relawan/laporan-saya` untuk melihat status laporan.

Lokasi laporan harus mewakili tempat kondisi jalan terjadi. Jangan memindahkan titik hanya ke pusat desa; pilih titik pada ruas jalan yang benar-benar terdampak.

### Pemeriksaan ruas

1. Buka `/relawan/pemeriksaan`.
2. Pilih tugas pemeriksaan yang tersedia.
3. Periksa ruas jalan utama atau penghubung yang berpotensi memblokade akses.
4. Catat kondisi berdasarkan ruas, bukan hanya berdasarkan titik pusat desa. Desa memiliki wilayah sebaran yang luas sehingga titik pusat tidak selalu menggambarkan lokasi jalan kritis.
5. Simpan hasil pemeriksaan dan tambahkan catatan yang dapat diverifikasi.

## 7. Panduan untuk koordinator

1. Login menggunakan akun koordinator.
2. Buka `/koordinator/verifikasi` untuk meninjau laporan masuk.
3. Buka detail laporan, cek lokasi pada peta, deskripsi, foto, dan konsistensi wilayah administratif.
4. Tetapkan status verifikasi sesuai bukti yang tersedia.
5. Gunakan `/koordinator/prioritas` untuk melihat ruas atau wilayah yang perlu didahulukan.
6. Gunakan `/koordinator/fasilitas` untuk mengelola fasilitas pendukung.
7. Gunakan `/koordinator/sitrep` untuk menyusun ringkasan situasi.
8. Gunakan `/koordinator/akun` untuk mengelola akun pengguna sesuai kebutuhan operasional.
9. Gunakan `/koordinator/audit` untuk meninjau jejak perubahan penting.

Saat menentukan ruas kritis, prioritaskan jalan utama dan jalur penghubung yang memiliki dampak akses paling besar. Jangan menyimpulkan kondisi seluruh desa hanya dari satu titik koordinat.

## 8. Memahami peta dan data

- **Titik desa** adalah referensi administratif, bukan batas persebaran seluruh permukiman.
- **Ruas kritis** sebaiknya dibaca sebagai bagian jalan yang memengaruhi akses menuju atau dari wilayah terdampak.
- **Laporan lapangan** adalah data observasi yang masih perlu ditinjau.
- **Status terverifikasi** hanya diberikan setelah koordinator memeriksa laporan.
- **Data resmi** dan **hasil analitik** diberi label berbeda di aplikasi.
- Layer peta dapat memakai sumber tile pihak ketiga; atribusi sumber harus tetap ditampilkan.

## 9. Perintah yang tersedia

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Membuat build produksi |
| `npm run seed:admin` | Menyiapkan akun koordinator |
| `npm run seed:responder` | Menyiapkan akun relawan |
| `npm run sync:magma` | Sinkronisasi data MAGMA sesuai konfigurasi |
| `npm run ingest` | Menjalankan pipeline ingest data |

## 10. Pemecahan masalah umum

### Tombol Masuk atau Buka Peta menghasilkan error

Pastikan server berjalan, URL aplikasi benar, dan tile map dapat diakses. Jika error hanya terjadi setelah login, hapus cookie sesi lokal lalu login kembali dengan akun yang sesuai.

### Muncul pesan “Anda tidak memiliki akses”

Pastikan email yang digunakan memiliki role yang benar di Supabase. Akun koordinator harus memakai area `/koordinator/*`, sedangkan akun relawan memakai area `/relawan/*`. Jangan menguji halaman koordinator dengan akun relawan.

### Wilayah administratif belum terisi

Klik ulang pada posisi yang tepat di peta dan tunggu proses pencarian lokasi selesai. Pastikan titik berada di wilayah data yang tersedia dan koneksi ke server tidak terputus.

### Peta tidak berada di Bandung

Muat ulang halaman dan gunakan tombol lokasi/reset peta. Jika masalah tetap muncul, periksa konfigurasi tile dan koordinat default di komponen peta.

## 11. Repository dan referensi teknis

- Repository: <https://github.com/x3phir/LokaAkses.git>
- Contoh environment: `.env.example`
- Migrasi database: `supabase/migrations/`
- Script operasional: `scripts/`
- Catatan komponen: `docs/COMPONENTS.md`
- Catatan penggunaan AI: `docs/AI-USAGE.md`
- Checklist guidebook: `docs/GUIDEBOOK-COMPLIANCE.md`

