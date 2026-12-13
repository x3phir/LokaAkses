# Wireframe — LokaAkses (nama kerja)

| | |
|---|---|
| Versi | 0.1 (draft) |
| Tanggal | 10 Desember 2026 |
| Merujuk | PRD (FR, BR, status kanonik §5), UserFlow (UF), TRD (API, parameter §4) |

**Peran dokumen ini.** Wireframe adalah pemilik tunggal untuk **tata letak layar, komponen UI (`C-xx`), rute halaman, simbol/pola status, dan teks antarmuka**. Isi kebutuhan ada di PRD, urutan interaksi di UserFlow, kontrak data di TRD. Setiap layar memuat baris `Ref` yang menunjuk ke FR, UF, API.
Wireframe berbentuk diagram ASCII (low-fidelity). Teks dalam `{kurung kurawal}` adalah data dinamis; nama berhuruf besar seperti `{REPORT_DESC_MAX_CHAR}` merujuk parameter TRD §4.

---

## 1. Prinsip, Komponen, dan Pola Status

### 1.1 Prinsip
1. **Relawan: mobile-first** (layar 360 px ke atas, sentuh, offline). **Koordinator dan Publik: desktop-first** pada layar lebar Command Center, tetap responsif.
2. Bahasa antarmuka Bahasa Indonesia (NFR-11). Waktu ditampilkan beserta zona (WIB/WITA/WIT).
3. Status tidak hanya dibedakan warna: selalu ada simbol/pola dan teks (NFR-10). Kontras teks memenuhi WCAG 2.1 AA; target sentuh ≥ 44 px; seluruh kontrol dapat dijangkau keyboard.
4. Data Resmi MAGMA dan Status Konektivitas dipisahkan (BR-05): Data Resmi hanya tampil di W-05 dan pada banner C-01; peta menampilkan status konektivitas yang berlabel jelas.
5. Tidak ada logo PVMBG, Badan Geologi, atau Kementerian ESDM pada layar mana pun (BR-03).
6. Keadaan standar pada setiap layar: *loading* (kerangka), kosong (pesan singkat), galat (pesan umum tanpa detail teknis), offline (penanda C-04).

### 1.2 Komponen

| ID | Komponen | Isi dan aturan |
|---|---|---|
| C-01 | Banner Atribusi MAGMA | Tiga butir wajib dalam satu blok: sumber (`SOURCE_TEXT`), waktu pembaruan sumber dan waktu diambil, serta disclaimer (`DISCLAIMER_TEXT`). Jika waktu sumber `null`, tampilkan "Waktu pembaruan sumber tidak tersedia". Tidak dapat ditutup. Muncul di setiap layar yang memuat data kebencanaan atau hasil turunannya. Bila `stale`, tampilkan peringatan "Data tidak terkini"; bila `expired`, jelaskan zona MAGMA tidak dipakai dalam perhitungan perkiraan. |
| C-02 | Legenda Status | Memuat seluruh label status ruas dan desa sesuai PRD §5.2 dan §5.3 beserta simbol §1.3. |
| C-03 | Pemilih Mode | Dua pilihan: **Terkonfirmasi** (default) dan **Perkiraan** (PRD §5.1). Pada mode Perkiraan semua hasil berakhiran "(perkiraan)". |
| C-04 | Indikator Konektivitas dan Kesegaran | Menampilkan [ONLINE]/[OFFLINE] dan status data **Terkini** / **Tidak terkini**; dihitung klien dari `fetched_at` (TRD §5.4). Bila `expired`, tampilkan juga bahwa zona MAGMA kedaluwarsa dan dikeluarkan dari perhitungan Perkiraan. |
| C-05 | Navigasi per peran | Publik: Peta, Data Resmi, Kerentanan, Tentang, Masuk. R+ menambah: Lapor, Laporan Saya, Rute. Koordinator menambah: Verifikasi, Prioritas, SitRep, Fasilitas, Akun, Audit. |
| C-06 | Lencana Status Desa | Simbol + label status konektivitas (§1.3) di daftar, peta, dan detail. |

### 1.3 Simbol dan pola status
Label teks mengikuti PRD §5.2 dan §5.3 (tidak diulang di tabel ini).

| Kode | Simbol | Pola garis / warna token |
|---|---|---|
| `ISOLATED` | `X` | `status-isolated`, merah tua |
| `DETOUR` | `~` | `status-detour`, oranye |
| `NORMAL` (desa) | `o` | `status-normal`, hijau |
| `UNKNOWN` | `?` | `status-unknown`, abu |
| `CONFIRMED_CUT` (ruas) | `===` | garis tebal solid, merah tua |
| `POTENTIALLY_IMPACTED` (ruas) | `---` | garis putus-putus, oranye |
| `SINGLE_ACCESS` | `!` | ikon peringatan, oranye |
| `REDUNDANT` | `o` | hijau |
| Fasilitas Vital | `+` | ikon berbeda per jenis (`HOSPITAL`, `PUSKESMAS`, `POSKO`) |

## 2. Peta Rute Halaman

| Rute | Layar | Peran | Perilaku akses |
|---|---|---|---|
| `/` | W-01, W-02 | Publik | — |
| `/desa/{villageId}` | W-03 | Publik | Panel di atas peta |
| `/kerentanan` | W-04 | Publik | — |
| `/data-resmi` | W-05 | Publik | — |
| `/tentang` | W-06 | Publik | — |
| `/masuk` | W-07 | Publik | Pengguna yang sudah masuk diarahkan ke menu perannya |
| `/relawan/lapor` | W-08 | R+ | Belum masuk → `/masuk` lalu kembali ke halaman semula |
| `/relawan/laporan-saya` | W-09 | R+ | idem |
| `/relawan/rute` | W-10 | R+ | idem |
| `/koordinator/verifikasi` | W-11 | Koordinator | Peran lain → halaman "Anda tidak memiliki akses" |
| `/koordinator/verifikasi/{reportId}` | W-12 | Koordinator | idem |
| `/koordinator/prioritas` | W-13 | Koordinator | idem |
| `/koordinator/sitrep` | W-14 | Koordinator | idem |
| `/koordinator/fasilitas` | W-15 | Koordinator | idem |
| `/koordinator/akun` | W-16 | Koordinator | idem |
| `/koordinator/audit` | W-17 | Koordinator | idem |


## 3. Layar

### W-01 Peta Utama (desktop)

**Rute:** `/` · **Peran:** Publik
**Ref:** FR-01, FR-03, FR-06, FR-19 · UF-01, UF-12 · API-01, API-02, API-03, API-04, API-05 · C-01…C-04

*Desktop ≥ 1024 px*

```text
+--------------------------------------------------------------------------------------------------+
| LokaAkses     [ Cari desa / fasilitas...                ]     Data Resmi   Tentang   Masuk       |
+--------------------------------------------------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG | Diperbarui: {source_updated_at} | Diambil: {fetched_at}         |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.                                                 |
| Kawasan: [ Koridor Cisarua ]  Admin: [ Semua wilayah v ] Data: Terkini / TIDAK TERKINI [ONLINE]      |
+--------------------------------------------------------------------------------------------------+
| MODE (C-03)                       | (peta MapLibre + PMTiles)      [+] [-] [Lokasi saya]         |
| (o) Terkonfirmasi                 |                                                              |
| ( ) Perkiraan                     |         X                    ~                    o          |
|                                   |      ====X====+                      ?                       |
| LEGENDA (C-02)                    |    o          - - - - -         ~         o                  |
| X  Terisolasi Total (Cut-Off)     |                   +                  ====+====               |
| ~  Akses Terbatas (Detour)        |       ~                  o                      X            |
| o  Akses Normal                   |                                                              |
| ?  Tidak Terhitung                |   Ketuk/klik desa -> panel detail (W-03)                     |
| === Terkonfirmasi Putus           |                                                              |
| --- Berpotensi Terdampak          |                                                              |
|     (Perlu Verifikasi)            |                                                              |
| +  Fasilitas Vital                |                                                              |
|                                   |                                                              |
| RINGKASAN WILAYAH                 |                                                              |
| Terisolasi Total : {n} desa       |                                                              |
| Akses Terbatas   : {n} desa       |                                                              |
| Akses Normal     : {n} desa       |                                                              |
| Tidak Terhitung  : {n} desa       | © OpenStreetMap contributors                                 |
+--------------------------------------------------------------------------------------------------+
```

- Banner C-01 selalu terlihat dan tidak dapat ditutup (BR-02).
- Mode `estimated`: seluruh status dan ringkasan diberi akhiran "(perkiraan)" dan ada tulisan "Perkiraan, perlu verifikasi" di atas peta.
- Data `stale`: banner berubah menjadi peringatan menonjol "DATA TIDAK TERKINI — terakhir diperbarui {waktu}"; peta tetap tampil tetapi tidak disajikan sebagai terkini. Data `expired`: lapisan zona MAGMA disembunyikan dan Mode `estimated` menjelaskan bahwa zona MAGMA kedaluwarsa sehingga perhitungan hanya memakai laporan terkonfirmasi.
- Offline: C-04 menampilkan [OFFLINE] dan umur data dari `fetched_at`.
- Kondisi kosong/galat: peta dasar tetap tampil; pesan singkat "Data konektivitas belum tersedia".
- Jika API konektivitas mengembalikan `calculation_unavailable` (`reason=no_usable_facility`), jangan tampilkan status atau ringkasan desa; tampilkan "Perhitungan belum tersedia: wilayah belum memiliki Fasilitas Vital aktif yang terhubung ke jaringan jalan".

### W-02 Peta Utama (mobile)

**Rute:** `/` · **Peran:** Publik
**Ref:** FR-01, FR-03, FR-06, FR-19 · UF-01 · API-01, API-02, API-03, API-04, API-05 · C-01…C-04

*Peta, lebar 360–1023 px*

```text
+----------------------------------------------------------+
| LokaAkses                         [Cari] [Menu]          |
+----------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG                           |
| Diperbarui: {source_updated_at} | Diambil: {fetched_at}  |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.         |
| Banner atribusi tidak dapat ditutup                      |
+----------------------------------------------------------+
| [ Terkonfirmasi | Perkiraan ]   (C-03)                   |
| Kawasan: [ Koridor Cisarua ]  Admin: [ Semua v ] [ONLINE]   |
+----------------------------------------------------------+
|       X               ~              o                   |
|    ====X====+                  ?                         |
|   o        - - - - -      ~                              |
|                                                          |
| [Legenda]                         [Lokasi saya]          |
| © OpenStreetMap contributors                             |
+----------------------------------------------------------+
|   Peta  |  Data Resmi  |  Kerentanan  |  Masuk           |
+----------------------------------------------------------+
```

*Lembar Legenda*

```text
+----------------------------------------------------------+
| LEGENDA (C-02)  — tampil sebagai lembar bawah            |
+----------------------------------------------------------+
| X  Terisolasi Total (Cut-Off)                            |
| ~  Akses Terbatas (Detour)                               |
| o  Akses Normal                                          |
| ?  Tidak Terhitung                                       |
| === Terkonfirmasi Putus                                  |
| --- Berpotensi Terdampak (Perlu Verifikasi)              |
| +  Fasilitas Vital                                       |
| [Tutup]                                                  |
+----------------------------------------------------------+
```

- Pada layar sempit teks banner C-01 boleh membungkus baris, tetapi tiga butir wajib tetap terbaca: sumber, waktu, disclaimer.
- Navigasi bawah mengikuti peran (C-05); gambar ini untuk Publik.

### W-03 Detail Desa

**Rute:** `/desa/{villageId}` · **Peran:** Publik
**Ref:** FR-04, FR-06, FR-19 · UF-01 · API-06 · C-01, C-04, C-06

*Panel samping (desktop) / lembar bawah (mobile)*

```text
+--------------------------------------------------------------------+
| Desa {nama}                                             [Tutup]    |
+--------------------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG                                     |
| Diperbarui: {source_updated_at} | Diambil: {fetched_at}            |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.                   |
+--------------------------------------------------------------------+
| Status: [X] Terisolasi Total (Cut-Off)                 (perkiraan) |
| Penduduk estimasi: {population_est}                                |
| Fasilitas terdekat: {nama} ({type})                                |
+--------------------------------------------------------------------+
| Rute normal : {jarak_km} km / ± {menit} menit (estimasi)           |
| Rute aktual : {jarak_km} km / ± {menit} menit (estimasi)           |
| Selisih     : +{jarak_km} km / +{menit} menit (Akses Terbatas)     |
| Isolasi     : "Tidak ada jalur roda empat ke fasilitas vital"      |
+--------------------------------------------------------------------+
| Ruas penyebab:                                                     |
|   - {nama jalan}   Terkonfirmasi Putus     diverifikasi {tanggal}  |
|   - {nama jalan}   Berpotensi Terdampak (Perlu Verifikasi)         |
+--------------------------------------------------------------------+
| [Lihat di peta]                  [Rute logistik] (khusus login)    |
+--------------------------------------------------------------------+
```

- Akhiran "(perkiraan)" hanya muncul pada Mode `estimated`.
- Baris Selisih tampil untuk status `DETOUR`; baris Isolasi tampil untuk `ISOLATED`; untuk `UNKNOWN` tampil "Data jalan tidak terhubung; bukan klaim kondisi lapangan".
- Tombol Rute logistik hanya tampil untuk R+ (mengarah ke W-10).
- Fasilitas terdekat berarti satu fasilitas aktif dengan jarak jaringan terpendek, tanpa memprioritaskan jenis; status/rute per jenis tidak ditampilkan pada detail desa.

### W-04 Cek Kerentanan Akses

**Rute:** `/kerentanan` · **Peran:** Publik
**Ref:** FR-05 · UF-02 · API-07

*Desktop*

```text
+------------------------------------------------------------------------------------------------------------+
| LokaAkses     [ Cari desa / fasilitas...                ]     Data Resmi   Tentang   Masuk                 |
+------------------------------------------------------------------------------------------------------------+
| Analisis struktur jaringan jalan, bukan prediksi bencana. Aplikasi ini bukan kanal peringatan resmi PVMBG. |
+------------------------------------------------------------------------------------------------------------+
| Kawasan: [ Koridor Cisarua ] Admin: [ Semua v ] | (peta: ruas kritis disorot untuk desa terpilih)                  |
|                                   |                                                                        |
| DESA BERGANTUNG PADA              |       !                    o                                           |
| SATU JALUR ({n} desa)             |    =====!=====                 o                                       |
| 1. {desa} · penduduk {n} · RSUD {n} |                !                                                     |
| 2. {desa} · penduduk {n} · Puskesmas {n} |                                                                  |
| 3. {desa} · penduduk {n} · Posko {n} | Ketuk desa -> sorot ruas kritisnya                                    |
| ...                               |                                                                        |
|                                   |                                                                        |
| Legenda:                          |                                                                        |
| o Punya jalur cadangan            |                                                                        |
| ! Bergantung pada satu jalur      |                                                                        |
| === Ruas kritis                   | © OpenStreetMap contributors                                           |
+------------------------------------------------------------------------------------------------------------+
```

- Tidak memakai Data Resmi MAGMA sehingga tidak ada banner kesegaran; keterangan di atas wajib tampil.
- Status `SINGLE_ACCESS` ditandai ikon "!" dan teks, bukan warna saja.
- Urutan daftar: penduduk bergantung terbanyak dahulu; jika sama, jumlah Fasilitas Vital terdampak dengan prioritas RSUD, puskesmas, lalu posko. Penduduk kosong dihitung 0 dan ditandai.
- Fasilitas terdampak bila sebelumnya berada pada komponen jalan utama dan menjadi terpisah saat ruas kritis dihapus.

### W-05 Data Resmi MAGMA

**Rute:** `/data-resmi` · **Peran:** Publik
**Ref:** FR-02, FR-19 · UF-03 · API-08 · C-01, C-04

*Desktop dan mobile (kolom tersusun)*

```text
+--------------------------------------------------------------------------------------------------+
| LokaAkses     [ Cari desa / fasilitas...                ]     Data Resmi   Tentang   Masuk       |
+--------------------------------------------------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG | Diperbarui: {source_updated_at} | Diambil: {fetched_at}         |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.                                                 |
| Data ditampilkan apa adanya dari sumber. Aplikasi tidak menafsirkan atau memprediksi.            |
+--------------------------------------------------------------------------------------------------+
| GUNUNG API                                                                                       |
| Nama            Status resmi (dari sumber)             Diperbarui sumber                         |
| {nama}          {official_level_raw}                   {source_updated_at}                       |
| {nama}          {official_level_raw}                   {source_updated_at}                       |
+--------------------------------------------------------------------------------------------------+
| GERAKAN TANAH                                                                                    |
| Lokasi          Keterangan resmi (dari sumber)         Diperbarui sumber                         |
| {lokasi}        {label_raw}                            {source_updated_at}                       |
+--------------------------------------------------------------------------------------------------+
| GEMPA BUMI                                                                                       |
| Waktu           Magnitudo   Kedalaman   Lokasi                                                   |
| {waktu}         {mag}       {km}        {lokasi}                                                 |
+--------------------------------------------------------------------------------------------------+
| Halaman ini terpisah dari peta konektivitas: status konektivitas BUKAN status kebencanaan.       |
+--------------------------------------------------------------------------------------------------+
```

- Kolom "Status resmi" dan "Keterangan resmi" diisi nilai mentah dari sumber (BR-01); tidak diberi warna ancaman buatan aplikasi.
- Jika API-08 tidak tersedia dan tidak ada cache: "Data resmi belum dapat dimuat" dengan tautan ke sumber.

### W-06 Tentang dan Atribusi

**Rute:** `/tentang` · **Peran:** Publik
**Ref:** FR-20 · UF-03

*Desktop dan mobile*

```text
+--------------------------------------------------------------------------------------------------+
| LokaAkses     [ Cari desa / fasilitas...                ]     Data Resmi   Tentang   Masuk       |
+--------------------------------------------------------------------------------------------------+
| TENTANG                                                                                          |
+--------------------------------------------------------------------------------------------------+
| Sumber data bencana : MAGMA Indonesia, PVMBG (via API MAGMA)                                     |
| Peta & jalan        : © OpenStreetMap contributors (lisensi ODbL)                                |
| Disclaimer          : Aplikasi ini bukan kanal peringatan resmi PVMBG.                           |
| Logo                : Aplikasi ini tidak menggunakan logo PVMBG, Badan Geologi, maupun ESDM.     |
+--------------------------------------------------------------------------------------------------+
| Lisensi komponen    : [ Daftar komponen, versi, lisensi ]   (docs/COMPONENTS.md)                 |
| Transparansi AI     : [ Alat AI yang dipakai dan kegunaannya ]   (docs/AI-USAGE.md)              |
| Privasi             : Foto dan laporan mentah tidak ditampilkan ke publik.                       |
| Kode sumber         : [ Repositori ]                                                             |
+--------------------------------------------------------------------------------------------------+
```

- Halaman statis; memuat seluruh butir yang diminta BR-02, BR-08, BR-09.

### W-07 Masuk dan Ganti Kata Sandi

**Rute:** `/masuk` · **Peran:** Publik
**Ref:** FR-07, FR-17 · UF-04 · API-09, API-10, API-11, API-12

*Masuk*

```text
+--------------------------------------------------------------------+
| MASUK                                                              |
+--------------------------------------------------------------------+
| Email      [                                    ]                  |
| Kata sandi [                                    ]                  |
| [ Masuk ]                                                          |
| Akun dibuat oleh Koordinator Posko. Tidak ada pendaftaran mandiri. |
+--------------------------------------------------------------------+
```

*Ganti kata sandi (kondisi `must_change_password`)*

```text
+------------------------------------------------------+
| GANTI KATA SANDI (wajib saat masuk pertama)          |
+------------------------------------------------------+
| Kata sandi baru      [                          ]    |
| Ulangi kata sandi    [                          ]    |
| Minimal 12 karakter                                  |
| [ Simpan ]                                           |
+------------------------------------------------------+
```

- Galat login selalu generik: "Email atau kata sandi salah". Setelah melewati batas percobaan: "Terlalu banyak percobaan, coba lagi nanti".
- Parameter pembatasan ada di TRD §4.

### W-08 Form Lapor

**Rute:** `/relawan/lapor` · **Peran:** R+
**Ref:** FR-08, FR-09 · UF-05 · API-13

*Mobile (utama)*

```text
+----------------------------------------------------------------------+
| LAPOR JALAN PUTUS                                       [Batal]      |
+----------------------------------------------------------------------+
| Status jaringan: [ONLINE]  / [OFFLINE - akan masuk antrean]          |
+----------------------------------------------------------------------+
| Lokasi   (o) Gunakan GPS      ( ) Pilih di peta                      |
|          Akurasi: ± {m} m      [ mini-peta ]                         |
| Kondisi  (o) Jalan terputus   ( ) Jembatan rusak                     |
| Deskripsi [                                        ]                 |
|           0/{REPORT_DESC_MAX_CHAR}                                   |
| Foto     (opsional) [ Ambil foto ] [ Pilih berkas ]                  |
|          Jika ada: maks {UPLOAD_MAX_MB} MB                            |
|          [ pratinjau ]  [Hapus]                                      |
+----------------------------------------------------------------------+
| [ Kirim laporan ]                                                    |
| Laporan menunggu verifikasi Koordinator sebelum memengaruhi peta.    |
+----------------------------------------------------------------------+
```

- Validasi klien: lokasi, jenis, tipe dan ukuran foto; validasi server tetap berlaku.
- Saat offline tombol berubah menjadi "Simpan ke antrean".
- Nilai `REPORT_DESC_MAX_CHAR` dan `UPLOAD_MAX_MB` berasal dari TRD §4.

### W-09 Laporan Saya dan Antrean Offline

**Rute:** `/relawan/laporan-saya` · **Peran:** R+
**Ref:** FR-09, FR-10 · UF-05, UF-06 · API-13, API-14, API-19

*Mobile (utama)*

```text
+------------------------------------------------------------------------------+
| LAPORAN SAYA                                                                 |
+------------------------------------------------------------------------------+
| [ Terkirim ]   [ Antrean offline ({n}/{OFFLINE_QUEUE_MAX}) ]                 |
+------------------------------------------------------------------------------+
| {tanggal}  Jalan terputus       Menunggu Verifikasi                          |
| {tanggal}  Jembatan ambles      Terverifikasi                                |
| {tanggal}  Jalan terputus       Ditolak: {review_note}                       |
| {tanggal}  Jalan terputus       Sudah Dibuka Kembali                         |
+------------------------------------------------------------------------------+
| Antrean offline:                                                             |
| {tanggal}  Jalan terputus       Menunggu kirim    [Kirim sekarang] [Hapus]   |
| [ Kirim semua sekarang ]                                                     |
+------------------------------------------------------------------------------+
```

- Label status laporan mengikuti PRD §5.4.
- Ketuk baris → detail dengan foto (API-19) dan catatan penolakan.

### W-10 Rute Logistik Alternatif

**Rute:** `/relawan/rute` · **Peran:** R+
**Ref:** FR-11 · UF-07 · API-05, API-15 · C-01, C-03

*Desktop dan mobile (kolom tersusun)*

```text
+--------------------------------------------------------------------------------------------------+
| LokaAkses  > Rute Logistik                                                                       |
+--------------------------------------------------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG | Diperbarui: {source_updated_at} | Diambil: {fetched_at}         |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.                                                 |
+--------------------------------------------------------------------------------------------------+
| ASAL                              | (peta: rute alternatif tebal, ruas terputus ditandai X)      |
| (o) Lokasi saya                   |                                                              |
| ( ) Pilih di peta                 |      o----------+                                            |
|                                   |                  \     X                                     |
| TUJUAN                            |                   +---------+  tujuan                        |
| [ Cari desa / fasilitas... ]      |                                                              |
|                                   | Tidak ada rute -> pesan:                                     |
| MODE                              | "Kendaraan roda empat tidak dapat masuk"                     |
| (o) Terkonfirmasi                 |                                                              |
| ( ) Perkiraan                     |                                                              |
|                                   |                                                              |
| [ Cari rute ]                     |                                                              |
|                                   |                                                              |
| HASIL                             |                                                              |
| Jarak  : {jarak_km} km            |                                                              |
| Waktu  : ± {menit} menit (est.)   |                                                              |
| Rute normal terhalang: ya/tidak   | © OpenStreetMap contributors                                 |
+--------------------------------------------------------------------------------------------------+
```

- Waktu adalah estimasi dari kecepatan asumsi (TRD §4), bukan data lalu lintas.

### W-11 Antrean Verifikasi

**Rute:** `/koordinator/verifikasi` · **Peran:** Koordinator
**Ref:** FR-12 · UF-08 · API-16

*Desktop*

```text
+--------------------------------------------------------------------------------------------------+
| Koordinator  > Antrean Verifikasi                                                                |
+--------------------------------------------------------------------------------------------------+
| Admin: [ Semua wilayah v ]   Status: [Menunggu] [Terverifikasi] [Ditolak] [Sudah Dibuka]          |
+--------------------------------------------------------------------------------------------------+
| Waktu       Pelapor        Jenis             Jarak ke ruas   Status              Aksi            |
| {waktu}     {nama}         Jalan terputus    {m} m           Menunggu Verifikasi [Buka]          |
| {waktu}     {nama}         Jembatan ambles   (tanpa ruas)    Menunggu Verifikasi [Buka]          |
| {waktu}     {nama}         Jalan terputus    {m} m           Terverifikasi       [Buka]          |
+--------------------------------------------------------------------------------------------------+
| Halaman {n} dari {n}   [<] [>]                                                                   |
+--------------------------------------------------------------------------------------------------+
```

- Laporan tanpa ruas kandidat diberi penanda "(tanpa ruas)" dan wajib dipilihkan ruas di W-12.

### W-12 Detail Verifikasi

**Rute:** `/koordinator/verifikasi/{reportId}` · **Peran:** Koordinator
**Ref:** FR-12, FR-13 · UF-08 · API-17, API-18, API-19

*Desktop*

```text
+--------------------------------------------------------------------------------------------------+
| Koordinator  > Antrean Verifikasi > Laporan {id}   Status: Menunggu Verifikasi                   |
+--------------------------------------------------------------------------------------------------+
| FOTO                              | (peta: titik laporan + kandidat ruas jalan)                  |
| [ foto laporan / "Foto tidak disertakan"] |                                                     |
|                                   |           * titik laporan                                    |
| Pelapor : {nama}                  |     ( ) ruas A     ( ) ruas B     ( ) ruas C                 |
| Jenis   : {jenis}                 |                                                              |
| Dikirim : {created_at}            | Ruas terpilih: {nama jalan / id}                             |
| Diambil : {captured_at}           |                                                              |
| Deskripsi:                        |                                                              |
| {teks deskripsi}                  |                                                              |
|                                   | © OpenStreetMap contributors                                 |
+--------------------------------------------------------------------------------------------------+
| Catatan (wajib bila ditolak): [                                                 ]                |
| [ Setujui ]    [ Tolak ]          (setelah Terverifikasi: [ Tandai sudah dibuka kembali ])       |
+--------------------------------------------------------------------------------------------------+
```

- [ Setujui ] nonaktif sampai ruas dipilih.
- Setelah Setujui, tampil konfirmasi "Peta Mode terkonfirmasi diperbarui".

### W-13 Prioritas Alat Berat

**Rute:** `/koordinator/prioritas` · **Peran:** Koordinator
**Ref:** FR-14 · UF-09 · API-20 · C-01, C-03

*Desktop*

```text
+--------------------------------------------------------------------------------------------------------------------+
| Koordinator  > Prioritas Alat Berat                                                                                |
+--------------------------------------------------------------------------------------------------------------------+
| Sumber: MAGMA Indonesia, PVMBG | Diperbarui: {source_updated_at} | Diambil: {fetched_at}                           |
| Aplikasi ini bukan kanal peringatan resmi PVMBG.                                                                   |
+--------------------------------------------------------------------------------------------------------------------+
| Kawasan: [ Koridor Cisarua ] | #  Titik blokir     Desa  Penduduk  RSUD  Puskesmas  Posko  Detour  |
| MODE                        | 1  {jalan}/{lap}    {n}   {n}       {n}   {n}         {n}    {km}   |
| (o) Terkonfirmasi           | 2  {jalan}/{lap}    {n}   {n}       {n}   {n}         {n}    {km}   |
| ( ) Perkiraan               | 3  {jalan}/{lap}    {n}   {n}       {n}   {n}         {n}    {km}   |
|                             |                                                                                      |
| Urutan: penduduk, desa,     | Perolehan kumulatif setelah #1-#3: {n} desa, {n} penduduk, fasilitas                  |
| RSUD, puskesmas, posko,     | (Jika perlu beberapa titik sekaligus: catatan ditampilkan)                           |
| lalu pengurangan detour.    | Penduduk kosong dihitung 0 dan ditandai "data penduduk tidak lengkap".               |
| Zona pada Mode Perkiraan    | tetap menjadi kendala.                                                               |
+--------------------------------------------------------------------------------------------------------------------+
| Rekomendasi berdasar jaringan jalan dan laporan terverifikasi; bukan penilaian kelayakan teknis di lapangan.       |
+--------------------------------------------------------------------------------------------------------------------+
```

- Memilih baris menyorot titik blokir dan desa yang pulih di peta (panel peta dibuka dari baris).
- Tanpa blokir terkonfirmasi: "Belum ada blokir terkonfirmasi".
- Ada blokir tetapi tidak ada pemulihan akses atau pengurangan detour terukur: "Ada blokir terkonfirmasi, tetapi tidak ada dampak akses terukur untuk diprioritaskan".
- Jika API-20 mengembalikan `calculation_unavailable` (`reason=no_usable_facility`): "Perhitungan belum tersedia: wilayah belum memiliki Fasilitas Vital aktif yang terhubung ke jaringan jalan".
- Jika `needs_joint_opening=true`: catatan "Perlu membuka beberapa titik bersamaan" tampil di atas tabel.

### W-14 Ekspor SitRep

**Rute:** `/koordinator/sitrep` · **Peran:** Koordinator
**Ref:** FR-15 · UF-10 · API-21

*Desktop*

```text
+--------------------------------------------------------------------------------------------------+
| Koordinator  > Ekspor SitRep                                                                     |
+--------------------------------------------------------------------------------------------------+
| Kawasan: [ Koridor Cisarua ]                                                                          |
| Mode    : (o) Terkonfirmasi   ( ) Perkiraan                                                      |
| Format  : (o) PDF (wajib MVP)                                                                    |
| CSV tersedia sebagai keluaran lanjutan.                                                         |
+--------------------------------------------------------------------------------------------------+
| PDF memuat waktu/wilayah, ringkasan desa, ruas terverifikasi, dan prioritas pembukaan beserta     |
| dampak penduduk/fasilitas; sumber, kesegaran, mode, serta disclaimer PVMBG.                       |
+--------------------------------------------------------------------------------------------------+
| [ Unduh ]                                                                                        |
+--------------------------------------------------------------------------------------------------+
```

- Jika data `stale`, pratinjau menampilkan peringatan dan berkas memuat penanda kedaluwarsa.

### W-15 Kelola Fasilitas Vital

**Rute:** `/koordinator/fasilitas` · **Peran:** Koordinator
**Ref:** FR-16 · UF-11 · API-22, API-23, API-24, API-25

*Desktop*

```text
+------------------------------------------------------------------------------------------------------+
| Koordinator  > Fasilitas Vital     Admin: [ Semua wilayah v ]                       [ + Tambah ]     |
+------------------------------------------------------------------------------------------------------+
| Nama               Jenis        Status           Snap ke jalan     Aksi                              |
| {nama}             RSUD         Aktif            {m} m             [Ubah] [Nonaktifkan]              |
| {nama}             Puskesmas    Aktif            {m} m             [Ubah] [Nonaktifkan]              |
| {nama}             Posko        Nonaktif         gagal snap (!)    [Ubah] [Aktifkan]                 |
+------------------------------------------------------------------------------------------------------+
| Form: Nama [      ] Jenis [ RSUD/Puskesmas/Posko v ] Wilayah [ Kota/Kabupaten v ]                |
| Lokasi [ pilih di peta ]  [ Simpan ]                                                               |
| Setelah simpan: konektivitas dihitung ulang.                                                         |
+------------------------------------------------------------------------------------------------------+
```

- Fasilitas gagal *snap* ditandai (!) dan tidak dipakai perhitungan.
- Data awal berasal dari dataset wilayah; Koordinator dapat memperbarui, menambah, menonaktifkan, dan mengaktifkan kembali fasilitas.

### W-16 Kelola Akun Relawan

**Rute:** `/koordinator/akun` · **Peran:** Koordinator
**Ref:** FR-17 · UF-11 · API-26, API-27, API-28

*Desktop*

```text
+--------------------------------------------------------------------------------------------------+
| Koordinator  > Akun Relawan                                              [ + Buat akun ]         |
+--------------------------------------------------------------------------------------------------+
| Nama            Email                    Peran        Status    Aksi                             |
| {nama}          {email}                  Relawan      Aktif     [Nonaktifkan] [Reset sandi]      |
| {nama}          {email}                  Relawan      Nonaktif  [Aktifkan]                       |
+--------------------------------------------------------------------------------------------------+
| Buat akun: Nama [        ]  Email [        ]   -> kata sandi sementara tampil SATU kali.         |
| Akun baru wajib mengganti kata sandi saat masuk pertama (W-07).                                  |
+--------------------------------------------------------------------------------------------------+
```

- Akun Koordinator tidak dibuat/dihapus dari layar ini (TRD §9).

### W-17 Log Audit

**Rute:** `/koordinator/audit` · **Peran:** Koordinator
**Ref:** FR-21 · UF-13 · API-29

*Desktop*

```text
+--------------------------------------------------------------------------------------------------+
| Koordinator  > Log Audit            Saring: [ Aksi v ] [ Pelaku v ] [ Tanggal v ]                |
+--------------------------------------------------------------------------------------------------+
| Waktu             Pelaku        Aksi              Objek                                          |
| {waktu}           {nama}        report.approve    laporan {id}                                   |
| {waktu}           {nama}        facility.update   fasilitas {id}                                 |
| {waktu}           {nama}        sitrep.export     wilayah {kode}                                 |
+--------------------------------------------------------------------------------------------------+
| Halaman {n} dari {n}   [<] [>]                                                                   |
+--------------------------------------------------------------------------------------------------+
```

- Hanya baca; tidak ada aksi ubah/hapus.
