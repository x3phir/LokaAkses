# PRD — LokaAkses (nama kerja)

| | |
|---|---|
| Versi | 0.1 (draft) |
| Tanggal | 10 Desember 2026 |
| Acara | MAGMA API Hackathon 2026 (PVMBG – Badan Geologi – Kementerian ESDM) |
| Nama aplikasi | Belum final. Opsi: LokaAkses, SambungDesa, NadiAkses, SanggaJalur, TilikAkses (OQ-05). Dokumen memakai "LokaAkses" sebagai nama kerja. |

**Peran dokumen ini.** PRD adalah pemilik tunggal untuk: tujuan, peran pengguna, glosarium & status kanonik (§5), aturan bisnis `BR-xx` (§6), kebutuhan fungsional `FR-xx` (§7), kebutuhan non-fungsional `NFR-xx` (§8), asumsi & pertanyaan terbuka (§11).
Dokumen lain **merujuk ID**, tidak menyalin isinya: arsitektur/API/parameter → TRD, skema data → ERD, alur → UserFlow, tata letak layar → Wireframe.

---

## 1. Ringkasan

LokaAkses adalah *Decision Support System* berbasis web (responsif + PWA) untuk Koordinator BPBD/posko sebagai pengguna utama, lalu relawan lapangan dan masyarakat. Aplikasi menjawab satu pertanyaan: **desa atau fasilitas vital mana yang akses jalan roda empatnya terputus, dan titik blokir mana yang paling berdampak jika dibuka lebih dulu**, dengan memotongkan data resmi API MAGMA dan laporan gangguan akses terverifikasi ke jaringan jalan OpenStreetMap dalam satu kawasan graf gabungan Koridor Cisarua.

Aplikasi **tidak** menafsirkan atau memprediksi status kebencanaan. Data resmi MAGMA ditampilkan apa adanya dan dipisahkan tegas dari Status Konektivitas yang dihitung aplikasi (BR-05).

## 2. Masalah

| # | Masalah | Hipotesis yang divalidasi lewat survei (§10) |
|---|---|---|
| P-1 | Kondisi jalan putus tersebar di WA/medsos tanpa struktur; posko sulit melihat gambaran utuh | H-01 |
| P-2 | Posko tidak tahu desa mana yang benar-benar tidak bisa dimasuki kendaraan roda empat | H-02 |
| P-3 | Alat berat terbatas; belum ada dasar objektif memilih titik yang dibuka lebih dulu | H-03 |
| P-4 | Warga dan relawan butuh akses tanpa instalasi aplikasi saat darurat | H-04 |

## 3. Tujuan dan Non-Tujuan

**Tujuan**

| ID | Tujuan |
|---|---|
| G-01 | Menampilkan Status Konektivitas per desa pada wilayah studi, dengan dua lapis kepastian (BR-06). |
| G-02 | Menyediakan prioritas pembukaan jalur (What-If Recovery) berbasis penduduk dan desa yang aksesnya pulih, lalu dampak ke Fasilitas Vital dengan urutan RSUD, puskesmas, posko. |
| G-03 | Memungkinkan relawan melaporkan jalan putus dengan foto, termasuk saat sinyal buruk (offline), dan koordinator memverifikasinya. |
| G-04 | Mematuhi seluruh aturan MAGMA Hackathon (§6) sehingga aman dari pengurangan nilai atau diskualifikasi. |

**Non-Tujuan**

| ID | Bukan cakupan |
|---|---|
| NG-01 | Prediksi letusan, gerakan tanah, atau gempa. |
| NG-02 | Mengubah, meringkas ulang, atau menafsirkan status/tingkat aktivitas resmi. |
| NG-03 | Routing evakuasi individu / navigasi *turn-by-turn*. |
| NG-04 | Aplikasi mobile native. |
| NG-05 | Kanal peringatan resmi atau notifikasi *push* peringatan. |
| NG-06 | Pelaporan oleh Publik tanpa login. |
| NG-07 | Tombol "sinkron sekarang" ke API MAGMA oleh pengguna (menjaga aturan batas pemanggilan, NFR-05). |
| NG-08 | Peta seluruh Indonesia; MVP dibatasi pada koridor Cisarua dan empat kecamatan terdekat (arsitektur tetap region-agnostic, NFR-13). |

## 4. Peran Pengguna

| Prioritas | Peran | Kode di PRD | Autentikasi | Tujuan utama |
|---:|---|---|---|---|
| 1 | Koordinator BPBD/Posko | Koordinator | Wajib login | Memantau konektivitas kawasan, memverifikasi laporan, memilih prioritas pembukaan akses, dan menyiapkan SitRep. |
| 2 | Relawan Lapangan | Relawan | Wajib login; akun dibuat Koordinator, tidak ada registrasi mandiri | Melaporkan gangguan akses dengan lokasi/foto opsional dan mencari rute logistik. |
| 3 | Publik (guest) | Publik | Tanpa login | Melihat status akses terkonfirmasi sebagai tampilan default (perkiraan dapat dipilih), Fasilitas Vital terdekat, kerentanan akses, dan informasi resmi MAGMA. |

Notasi: **R+** = Relawan **dan** Koordinator. Pemetaan ke nilai basis data: Relawan = `responder`, Koordinator = `admin` (enum `user_role`, lihat ERD §4). Publik tidak disimpan sebagai pengguna.

## 5. Glosarium dan Status Kanonik

Nilai kode di bawah dipakai persis sama di seluruh dokumen dan kode. Perubahan nama kode harus dimulai dari PRD.

### 5.1 Mode Tampilan
| Kode | Label UI | Arti |
|---|---|---|
| `confirmed` (default) | Terkonfirmasi | Hanya ruas `CONFIRMED_CUT` yang memotong graf. |
| `estimated` | Perkiraan | Ruas `CONFIRMED_CUT` **dan** ruas `POTENTIALLY_IMPACTED` memotong graf. Semua hasil diberi label "(perkiraan)". |

### 5.2 Status Ruas Jalan (turunan, tidak disimpan di tabel)
| Kode | Label UI | Syarat |
|---|---|---|
| `NORMAL` | Normal | Bukan dua status di bawah. |
| `POTENTIALLY_IMPACTED` | Berpotensi Terdampak (Perlu Verifikasi) | Ruas beririsan dengan zona aktif dari data MAGMA yang belum kedaluwarsa. |
| `CONFIRMED_CUT` | Terkonfirmasi Putus | Ada laporan berstatus `VERIFIED` pada ruas tersebut. Menang atas status lain. |

### 5.3 Status Konektivitas Desa (turunan, tidak disimpan)
| Kode | Label UI | Arti |
|---|---|---|
| `ISOLATED` | Terisolasi Total (Cut-Off) | Seluruh jalur roda empat ke semua Fasilitas Vital aktif terputus. |
| `DETOUR` | Akses Terbatas (Detour) | Jalur terpendek semula terputus tetapi ada rute alternatif lebih panjang; tampilkan selisih jarak dan estimasi waktu. |
| `NORMAL` | Akses Normal | Jarak terpendek ke Fasilitas Vital tidak berubah. |
| `UNKNOWN` | Tidak Terhitung | Desa tidak terhubung ke jaringan jalan roda empat pada kondisi normal (data OSM tidak lengkap atau titik tidak dapat di-snap). Bukan klaim tentang kondisi lapangan. |

Definisi algoritma ada di TRD §7.

### 5.4 Status Laporan Jalan
| Kode | Label UI | Arti |
|---|---|---|
| `PENDING` | Menunggu Verifikasi | Terkirim, menunggu Koordinator. Tidak memotong graf. |
| `VERIFIED` | Terverifikasi | Disetujui Koordinator; ruas terkait menjadi `CONFIRMED_CUT`. |
| `REJECTED` | Ditolak | Ditolak Koordinator (catatan wajib). Tidak memotong graf. |
| `RESOLVED` | Sudah Dibuka Kembali | Sebelumnya `VERIFIED`, kini ditandai sudah dibuka kembali. Tidak memotong graf. |

### 5.5 Kerentanan Akses Pra-Bencana
| Kode | Label UI | Arti |
|---|---|---|
| `SINGLE_ACCESS` | Bergantung pada satu jalur | Pemutusan satu ruas tertentu saja sudah cukup mengisolasi desa. |
| `REDUNDANT` | Punya jalur cadangan | Tidak ada satu ruas pun yang jika putus mengisolasi desa. |

Ini ukuran struktur jaringan jalan, **bukan** prediksi bencana (BR-01).

### 5.6 Istilah lain
| Istilah | Definisi |
|---|---|
| Kawasan Graf | Gabungan lima kecamatan di sekitar Cisarua yang dihitung sebagai satu jaringan jalan: Cisarua, Parongpong, Ngamprah, Padalarang, dan Lembang. Pemilihan wilayah administratif hanya memfilter tampilan; status konektivitas, rute, dan prioritas tetap menghitung jalan serta Fasilitas Vital lintas batas dalam koridor ini. |
| Data Resmi MAGMA | Konten yang diambil dari API MAGMA dan ditampilkan tanpa diubah labelnya. |
| Fasilitas Vital | RSUD (`HOSPITAL`), Puskesmas (`PUSKESMAS`), Posko (`POSKO`); dikelola Koordinator. |
| Jenis Zona | `VOLCANO_RADIUS` (radius bahaya gunung api), `GROUND_MOVEMENT` (gerakan tanah). Gempa bumi tidak membentuk zona; hanya tampil sebagai Data Resmi pada panel FR-02 (OQ-02). |
| Bentuk Zona | `OFFICIAL_AREA` = geometri resmi dari MAGMA; `CHECK_AREA` = area pemeriksaan hasil buffer titik, hanya penanda "perlu dicek", bukan klaim luas bahaya. |
| Jenis Laporan | `ROAD_BLOCKED` (Jalan terputus) dan `BRIDGE_COLLAPSED` (Jembatan rusak/ambles); jenis ini menyatakan kondisi akses, bukan penyebab kejadian. Keduanya memutus satu ruas bila terverifikasi. |
| SitRep | Laporan Situasi hasil ekspor Koordinator (FR-15). |

---

## 6. Aturan Bisnis dan Kepatuhan

Pelanggaran BR-01 s.d. BR-04 berisiko pengurangan nilai berat atau diskualifikasi.

| ID | Aturan |
|---|---|
| BR-01 | Dilarang memprediksi atau menafsirkan ulang status resmi. Label/tingkat aktivitas dari MAGMA ditampilkan verbatim; tidak ada fitur prediksi letusan. |
| BR-02 | Setiap tampilan data kebencanaan wajib memuat: sumber ("MAGMA Indonesia, PVMBG"), waktu publikasi/pembaruan terakhir (dan waktu cache), serta keterangan eksplisit bahwa aplikasi bukan kanal peringatan resmi PVMBG. Jika sumber tidak menyediakan waktu pembaruan, tampilkan keterangan bahwa waktu tersebut tidak tersedia; jangan menggantinya dengan waktu cache. Berlaku juga untuk hasil ekspor SitRep. |
| BR-03 | Dilarang memakai logo PVMBG, Badan Geologi, atau Kementerian ESDM. |
| BR-04 | Data cache yang melewati ambang kesegaran tidak boleh tampil seolah terkini; zona MAGMA yang melewati ambang kedaluwarsa tidak dipakai dalam Mode `estimated`. Ambang waktu ada di TRD §4. |
| BR-05 | Data Resmi MAGMA dan Status Konektivitas dipisahkan tegas secara visual dan penamaan. Status Konektivitas bukan status kebencanaan. |
| BR-06 | Status ruas memiliki dua lapis: `POTENTIALLY_IMPACTED` (otomatis) dan `CONFIRMED_CUT` (diverifikasi Koordinator). |
| BR-07 | Hanya laporan `VERIFIED` yang memotong graf pada Mode `confirmed`. Foto dan laporan mentah tidak pernah tampil ke Publik. |
| BR-08 | Seluruh library, framework, database, dataset, dan layanan runtime (termasuk peta) berlisensi open-source jelas; daftar komponen + versi + lisensi wajib didokumentasikan. |
| BR-09 | Penggunaan asisten AI dicantumkan (nama alat dan kegunaannya) dan tim memahami seluruh kode saat demo. |
| BR-10 | Hak ekonomi karya dialihkan ke PVMBG; arsitektur dan dokumentasi harus mudah dipelihara pihak lain. |
| BR-11 | Fitur unggah berkas dan fungsi administrasi wajib terautentikasi dan berotorisasi per peran. |

## 7. Kebutuhan Fungsional

Prioritas: **P0** wajib ada saat demo, **P1** target kuat, **P2** bila waktu tersisa.

| ID | Kebutuhan | Peran | Prio | Kriteria penerimaan |
|---|---|---|---|---|
| FR-01 | Peta konektivitas: desa dengan Status Konektivitas, ruas terdampak, dan Fasilitas Vital di atas basemap | Publik | P0 | Status ditandai warna **dan** ikon; legenda tersedia; ruas `POTENTIALLY_IMPACTED` dan `CONFIRMED_CUT` tampak berbeda |
| FR-02 | Panel Data Resmi MAGMA (gunung api, gerakan tanah, gempa bumi) apa adanya, terpisah dari peta konektivitas | Publik | P0 | Nilai dan label tidak dimodifikasi (BR-01); atribusi lengkap (BR-02) |
| FR-03 | Pencarian desa/fasilitas dan pemusatan peta | Publik | P0 | Ketik ≥ 3 huruf → maks. 10 hasil; memilih hasil memusatkan peta dan membuka detail |
| FR-04 | Detail desa: status, penduduk estimasi, satu Fasilitas Vital terdekat (jenis apa pun), rute normal vs aktual dengan selisih jarak dan estimasi waktu, ruas penyebab | Publik | P0 | Fasilitas terdekat ditentukan oleh jarak jaringan, tanpa prioritas jenis; tidak perlu menampilkan rute terpisah per jenis. Desa `DETOUR` menampilkan selisih; desa `ISOLATED` menampilkan ruas penyebab |
| FR-05 | Cek Kerentanan Akses pra-bencana: daftar desa `SINGLE_ACCESS` dan ruas kritisnya | Publik | P0 | Tidak bergantung data MAGMA; ada keterangan "bukan prediksi bencana"; urutkan penduduk bergantung menurun, lalu jumlah fasilitas yang terdampak jika salah satu ruas kritis putus dengan prioritas RSUD > puskesmas > posko; penduduk NULL dihitung 0 dan ditandai |
| FR-06 | Pilih Mode Tampilan (`confirmed` / `estimated`) | Publik | P0 | Hasil mode `estimated` selalu berlabel "(perkiraan)"; mode default `confirmed` |
| FR-07 | Login, logout, ganti kata sandi, pembatasan akses per peran | R+ | P0 | Tanpa registrasi mandiri; halaman peran lain ditolak |
| FR-08 | Kirim laporan gangguan akses jalan: lokasi (GPS atau pilih di peta), kondisi akses, deskripsi, foto opsional | R+ | P0 | Kondisi akses (jalan terputus/jembatan rusak) dicatat tanpa mewajibkan penyebab; lokasi manual diperbolehkan; jika foto disertakan, tipe dan ukuran divalidasi; laporan masuk sebagai `PENDING` |
| FR-09 | Antrean offline: laporan disimpan lokal dan terkirim otomatis saat online, tanpa duplikat | R+ | P0 | Laporan tersimpan lokal saat offline dan dikirim otomatis saat koneksi pulih ketika aplikasi berjalan; bila aplikasi ditutup dan browser tidak mendukung Background Sync, dikirim pada pembukaan berikutnya; pengiriman ulang tidak membuat duplikat |
| FR-10 | Riwayat laporan saya beserta statusnya | R+ | P1 | Menampilkan status laporan (§5.4) dan catatan penolakan bila ada |
| FR-11 | Rute logistik alternatif roda empat dari titik pengguna ke desa/fasilitas dengan ruas terputus dihindari | R+ | P1 | Jika tidak ada rute, tampil pesan bahwa kendaraan roda empat tidak bisa masuk |
| FR-12 | Verifikasi laporan: lihat lokasi dan foto bila tersedia, pilih ruas terkait, setujui/tolak dengan catatan | Koordinator | P0 | Setuju → status `VERIFIED` dan peta Mode `confirmed` ikut berubah |
| FR-13 | Tandai laporan `VERIFIED` sebagai dibuka kembali (`RESOLVED`) | Koordinator | P1 | Ruas kembali tidak memotong graf |
| FR-14 | Prioritas alat berat (What-If Recovery): urutan titik blokir terkonfirmasi yang paling banyak memulihkan akses | Koordinator | P0 | Urutkan perolehan secara berjenjang: (1) penduduk pulih, (2) desa pulih, (3) RSUD yang kembali terhubung ke jaringan utama, (4) puskesmas, (5) posko, (6) pengurangan total jarak detour; bila tidak ada dampak terukur, tampilkan keadaan kosong; bila tidak ada blokir, nyatakan belum ada blokir terkonfirmasi |
| FR-15 | Ekspor SitRep PDF wajib MVP; CSV target lanjutan | Koordinator | P0 (PDF); P1 (CSV) | PDF memuat waktu dan wilayah, ringkasan status desa, ruas terputus terverifikasi, prioritas pembukaan beserta penduduk/fasilitas yang pulih, sumber, label kesegaran, dan disclaimer BR-02 |
| FR-16 | Kelola Fasilitas Vital (dataset awal, tambah, ubah, nonaktifkan/aktifkan kembali) | Koordinator | P0 | Wilayah awal diisi dari dataset; Koordinator dapat memperbarui; perubahan memicu hitung ulang konektivitas |
| FR-17 | Kelola akun Relawan (buat, nonaktifkan, reset kata sandi) | Koordinator | P1 | Akun baru wajib ganti kata sandi saat login pertama |
| FR-18 | Sinkronisasi terjadwal data MAGMA ke cache dan penyimpanan | Sistem | P0 | Tidak melanggar batas pemanggilan (NFR-05) |
| FR-19 | Indikator kesegaran data; data yang tidak terkini diberi label dan tidak tampil seolah terkini | Sistem | P0 | Sesuai BR-04; berfungsi juga saat pengguna offline dan menjelaskan bila zona MAGMA kedaluwarsa |
| FR-20 | Halaman Tentang: atribusi, disclaimer, daftar lisensi komponen, transparansi AI, ringkasan privasi | Publik | P1 | Memuat seluruh butir BR-02, BR-08, BR-09 |
| FR-21 | Log audit aksi Koordinator | Koordinator | P2 | Aksi verifikasi, ubah fasilitas, kelola akun, ekspor tercatat |

## 8. Kebutuhan Non-Fungsional

Cara pemenuhan teknis ada di TRD (kolom "Implementasi"); PRD hanya menyatakan **apa** yang harus dipenuhi.

| ID | Kategori | Kebutuhan | Target / Ukuran | Implementasi |
|---|---|---|---|---|
| NFR-01 | Keamanan transport | Demo daring seluruhnya HTTPS | 100% rute via HTTPS | TRD §14 |
| NFR-02 | Autentikasi & otorisasi | Fitur unggah dan administrasi terautentikasi; RBAC 3 peran | 0 endpoint terlindungi yang dapat diakses tanpa sesi | TRD §9 |
| NFR-03 | Validasi input | Seluruh input dan unggahan divalidasi (tipe/magic bytes, ukuran) | Lolos uji unggahan berbahaya | TRD §10 |
| NFR-04 | Rahasia API | App ID dan Secret Key MAGMA hanya di server; `.env.example` disertakan | 0 rahasia di repositori atau klien | TRD §13 |
| NFR-05 | Kepatuhan batas API MAGMA | Login maks. 1x/jam (token dipakai ulang), caching wajib, tanpa polling < 3 detik | Terbukti dari log pemanggilan | TRD §5 |
| NFR-06 | Audit dependensi | Hasil pemindaian kerentanan dependensi dilampirkan | 0 temuan *critical/high* tak teratasi saat submit | TRD §11, §16 |
| NFR-07 | Performa tampilan | Muat awal peta cepat di jaringan seluler; respons API terkonsep | Target: ≤ 3 dtk muat awal di 4G; P95 respons API cache ≤ 500 ms | TRD §7, §12 |
| NFR-08 | Performa komputasi | Hitung ulang konektivitas dan dampak What-If setelah perubahan laporan atau Fasilitas Vital | Target ≤ 3 dtk (dibenchmark hari ke-2) | TRD §7 |
| NFR-09 | PWA | Dapat dipasang; shell dan data terakhir yang tersimpan tersedia offline bagi Publik; antrean laporan tersedia bagi Relawan | Lolos uji mode pesawat; peta seluruh wilayah tidak wajib tersedia offline | TRD §12 |
| NFR-10 | Aksesibilitas | Status tidak hanya berbasis warna; kontras WCAG 2.1 AA; layar 360 px–1920 px | Lolos pemeriksaan manual dan otomatis | Wireframe §1 |
| NFR-11 | Bahasa | Antarmuka Bahasa Indonesia | 100% teks UI | Wireframe §1 |
| NFR-12 | Open-source | 100% komponen open-source, berlisensi jelas | Daftar komponen/versi/lisensi lengkap | TRD §3 |
| NFR-13 | Keterpeliharaan | Region-agnostic; dokumentasi; uji otomatis inti | Menambah kabupaten tanpa mengubah kode aplikasi | TRD §6, §16 |
| NFR-14 | Privasi | Foto tidak publik; metadata EXIF dihapus; data pribadi minimal | 0 foto/PII dapat diakses Publik | TRD §10 |
| NFR-15 | Keandalan | Saat API MAGMA tidak tersedia, aplikasi tetap berjalan dengan cache berlabel tidak terkini | Tidak ada halaman error karena MAGMA down | TRD §5 |
| NFR-16 | Observabilitas | Log terstruktur dan *health check* | Dapat menelusuri satu siklus sinkronisasi | TRD §14 |

## 9. Cakupan MVP dan Rencana Sprint

**Dalam cakupan MVP:** lima kecamatan terdekat dari Cisarua, yaitu Cisarua, Parongpong, Ngamprah, Padalarang, dan Lembang; seluruh FR P0; FR P1 sebisanya; satu instansi demo HTTPS. Koridor ini berada di Kabupaten Bandung Barat dan dihitung sebagai satu jaringan jalan lintas kecamatan.
**Di luar cakupan:** seluruh NG-01 s.d. NG-08.

| Hari | Fokus (target) |
|---|---|
| Hari 1 — Kamis 10 Des | Technical briefing + akses API; konfirmasi OQ-01, OQ-02; siapkan batas resmi lima kecamatan dan sumber data (OQ-03/OQ-07); boilerplate repo; ingestion graf; sebar survei |
| Hari 2 — Jumat 11 Des | FR-18/19 (adapter MAGMA, cache, kesegaran data); mesin graf, klasifikasi dan kerentanan FR-05; FR-01 s.d. FR-04, FR-06; benchmark NFR-08 |
| Hari 3 — Sabtu 12 Des | FR-07, FR-08/09, FR-12, FR-14, dataset dan pengelolaan Fasilitas Vital FR-16; uji usability mikro (5–10 orang) |
| Hari 4 — Minggu 13 Des | FR-15 PDF, FR-20; CSV bila waktu memungkinkan; penguncian keamanan dan audit dependensi; dokumentasi; submit **sebelum 14 Des** |

## 10. Metrik dan Validasi

Survei: 50–100 responden + 10–15 relawan/perangkat desa, lalu uji usability mikro 5–10 orang pada hari 3–4.

| ID | Hipotesis (bukan klaim; diuji survei) |
|---|---|
| H-01 | Informasi jalan putus saat ini bergantung pada pesan tak terstruktur (WA/medsos). |
| H-02 | Posko kesulitan mengetahui desa mana yang tidak dapat dimasuki kendaraan roda empat. |
| H-03 | Relawan/posko membutuhkan dasar prioritas pembukaan jalur bagi alat berat. |
| H-04 | Responden lebih memilih akses web tanpa instalasi saat darurat. |

| ID | Metrik keberhasilan |
|---|---|
| M-01 | ≥ 80% peserta pada tiap peran menyelesaikan tugas intinya: BPBD memeriksa laporan, membaca prioritas, dan mengunduh SitRep PDF; Relawan menyimpan/mengirim laporan; Publik memeriksa status akses desa. |
| M-02 | Waktu dari laporan `VERIFIED` hingga peta Mode `confirmed` berubah ≤ target NFR-08. |
| M-03 | 100% layar yang memuat data kebencanaan lolos daftar periksa BR-02. |
| M-04 | 0 temuan dependensi *critical/high* tak teratasi saat submit (NFR-06). |
| M-05 | H-01 s.d. H-04 dinyatakan didukung bila ≥ 60% responden pada kelompok sasaran menjawab sesuai hipotesis; hasil dilaporkan bersama jumlah responden dan proporsinya. Jika jumlah minimum survei (§10) tidak tercapai, hasil dinyatakan belum konklusif. Untuk H-04, jawaban yang mendukung berarti memilih akses web tanpa instalasi sebagai preferensi saat darurat. |

## 11. Asumsi, Risiko, Pertanyaan Terbuka

| ID | Hal | Dampak jika meleset | Rencana |
|---|---|---|---|
| OQ-01 | Struktur dan endpoint API MAGMA baru diketahui saat technical briefing 10 Des | Adapter dan pemetaan zona berubah | Adapter terisolasi (TRD §5); finalisasi hari 1 |
| OQ-02 | Apakah gempa bumi boleh menghasilkan area terdampak. Default: **tidak**, hanya lapisan informasi, karena buffer dari magnitudo adalah penafsiran sendiri (BR-01) | Jika panitia memperbolehkan, tambah jenis zona | Tanyakan saat briefing |
| OQ-03 | Sumber data titik desa dan penduduk dengan lisensi terbuka jelas | `population_est` kosong → dampak penduduk tidak terhitung | Cari dataset terbuka; jika tidak ada, tampilkan hanya jumlah desa |
| OQ-04 | Kelengkapan cakupan OSM dan MAGMA pada lima kecamatan koridor Cisarua | Beberapa lapisan mungkin belum mencakup seluruh wilayah | Audit cakupan saat ingestion; batas studi tetap mengikuti lima kecamatan yang ditetapkan |
| OQ-05 | Nama aplikasi final | Harus sinkron di UI, docs, repositori | Putuskan hari 1 |
| OQ-06 | Definisi "open-source" menurut panitia; rencana memakai Valkey (BSD-3), bukan Redis | Penalti jika dianggap tidak OSS | Konfirmasi saat briefing |
| OQ-07 | Ketersediaan dan lisensi dataset awal Fasilitas Vital beserta kelengkapan koordinat | Fasilitas yang tidak lengkap dapat memengaruhi konektivitas dan prioritas | Catat sumber, tanggal, dan lisensi dataset; Koordinator dapat memperbaruinya |
| R-01 | Kelengkapan jalan OSM di pelosok rendah | Status `UNKNOWN` banyak | Jelaskan bahwa fokus roda empat; tampilkan statistik cakupan |
| R-02 | Waktu 4 hari | Fitur P1/P2 tidak selesai | Prioritas P0 di hari 1–3 |
| R-03 | Laporan palsu/hoaks | Graf konfirmasi rusak | Hanya `VERIFIED` yang memotong graf (BR-07) |
| R-04 | Cakupan MVP lima kecamatan tetap dapat di-ingest dalam waktu hackathon | Data graf/fasilitas tidak lengkap atau performa meleset | Siapkan ingestion otomatis dan ukur cakupan/performa lebih awal; tampilkan data yang tidak lengkap secara transparan |

## 12. Pemetaan ke Kriteria Penilaian

| Kriteria (bobot) | Dipenuhi oleh |
|---|---|
| Relevansi & dampak ketangguhan (25%) | G-01…G-03, FR-01, FR-04, FR-05, FR-14; validasi lewat survei §10 |
| Inovasi & kreativitas (20%) | Dua lapis status ruas (BR-06), What-If Recovery (FR-14), kerentanan akses (FR-05) |
| Pemanfaatan & integrasi API MAGMA (20%) | FR-02, FR-18, FR-19, NFR-05 |
| Fungsionalitas & kualitas teknis (20%, termasuk 7% keamanan) | NFR-01…NFR-06, NFR-14, BR-11 |
| Keberlanjutan & potensi pengembangan (15%) | NFR-13, BR-10, NG-08 (region-agnostic) |
