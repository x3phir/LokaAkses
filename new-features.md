# Permintaan Fitur Baru — Layer Peta LokaAkses

## NF-01 — Panel layer peta yang dapat dikombinasikan

**Status:** Permintaan untuk evaluasi dan implementasi oleh agen developer  
**Prioritas usulan:** P1 setelah peta konektivitas inti berfungsi  
**Peminta:** Pengguna LokaAkses  
**Referensi konsep:** [CalTopo Map Layers](https://caltopo.com/map.html#ll=-6.81786,-253.1044&z=12&b=imagery&o=r4&n=0.43&a=sf%2Csma%2Cwxd_wspd-01%2Csld_today-average%2Cavy) dan tangkapan layar panel **Map Layers** yang dilampirkan pada permintaan.

### Tujuan

Pengguna ingin peta LokaAkses memiliki panel **Layer Peta** seperti konsep CalTopo: pengguna dapat memilih peta dasar, menyalakan beberapa layer tematik sekaligus, mengatur transparansi layer yang mendukungnya, dan melihat legenda/kontrol layer yang aktif. Tujuannya agar pengguna dapat menyesuaikan konteks peta untuk pemantauan konektivitas, dampak bencana, dan kerentanan akses.

Ini adalah permintaan untuk mengadaptasi **pola interaksi dan kemampuan menggabungkan layer**, bukan menyalin layer khusus CalTopo seperti data longsoran salju, lahan publik, atau data berbayar mereka.

### Kebutuhan produk

1. Sediakan panel **Layer Peta** yang dapat dibuka/tutup pada tampilan peta.
2. Pengguna dapat memilih tepat satu basemap pada satu waktu. Kandidat awal:
   - **Peta jalan** sebagai pilihan awal/default.
   - **Citra satelit**, jika sumber data dan lisensinya memenuhi aturan PRD BR-08.
   - **Medan/topografi**, jika sumber data dan lisensinya memenuhi aturan PRD BR-08.
3. Pengguna dapat menyalakan beberapa overlay sekaligus, dengan kategori dan nama yang jelas. Kandidat overlay LokaAkses:
   - **Kondisi akses:** ruas terverifikasi putus dan, hanya pada mode `estimated`, ruas berpotensi terdampak.
   - **Konektivitas desa:** status `ISOLATED`, `DETOUR`, `NORMAL`, dan `UNKNOWN`.
   - **Kerentanan pra-bencana:** desa `SINGLE_ACCESS` serta ruas kritisnya.
   - **Fasilitas Vital:** RSUD, puskesmas, dan posko, dengan simbol berbeda.
   - **Zona/data resmi MAGMA:** hanya bila tersedia dan sesuai batasan PRD; layer harus dibedakan secara visual dari hasil analisis konektivitas LokaAkses.
   - **Batas administrasi:** Kota Bandung, Kabupaten Bandung, dan Kabupaten Bandung Barat.
4. Untuk overlay yang mendukungnya, sediakan kontrol **opasitas/transparansi**. Kontrol tidak wajib untuk semua layer; misalnya titik fasilitas dapat tetap memakai simbol dengan opasitas penuh.
5. Sediakan **legenda yang mengikuti layer aktif**, termasuk arti warna/simbol dan keterangan bila data merupakan perkiraan.
6. Tampilkan ketersediaan atau status data yang relevan pada layer dinamis, termasuk waktu pembaruan dan label tidak terkini sesuai aturan PRD tentang kesegaran data. Layer MAGMA yang kedaluwarsa tidak boleh digunakan dalam perhitungan mode `estimated`.
7. Mematikan overlay hanya menyembunyikan visualisasinya. Jangan mengubah status laporan, mode `confirmed`/`estimated`, hasil hitung konektivitas, atau hasil prioritas.
8. Simpan pilihan basemap dan overlay untuk sesi/perangkat pengguna agar peta dapat dibuka kembali dengan tampilan yang sama. Pilihan pengguna tidak boleh mengubah default publik yang sudah ditetapkan: mode `confirmed`.
9. Panel dan simbol layer harus dapat digunakan pada desktop dan layar ponsel, dengan label teks yang terbaca dan kontrol yang tidak bergantung pada warna saja.

### Usulan kategori panel

Susunan kategori awal dapat mengikuti pola referensi, tetapi memakai istilah dan data LokaAkses:

| Kategori | Contoh kontrol |
|---|---|
| Peta Dasar | Peta jalan, citra satelit, medan/topografi |
| Akses & Konektivitas | Gangguan terverifikasi, perkiraan terdampak, status konektivitas desa |
| Kerentanan | Desa bergantung pada satu jalur, ruas kritis |
| Fasilitas | RSUD, puskesmas, posko |
| Data Resmi | Zona/overlay MAGMA yang tersedia dan layak ditampilkan |
| Referensi Wilayah | Batas administrasi |

Kategori dan ketersediaan aktual dapat disesuaikan developer setelah memeriksa sumber peta, lisensi, serta data yang benar-benar tersedia. Jangan menampilkan kontrol layer yang belum tersedia seolah-olah aktif atau didukung.

### Kriteria penerimaan usulan

- Pengguna dapat mengganti basemap tanpa kehilangan overlay yang sedang dipilih.
- Pengguna dapat mengaktifkan dan menonaktifkan lebih dari satu overlay.
- Kontrol overlay memiliki label, legenda, dan simbol yang jelas; overlay dinamis menunjukkan status kesegaran data yang diperlukan.
- Mode `confirmed` tetap menjadi mode default, dan ruas perkiraan tidak muncul sebagai gangguan terverifikasi.
- Data resmi MAGMA tetap teratribusi dan terpisah secara visual dari analisis konektivitas LokaAkses sesuai PRD BR-01, BR-02, BR-04, dan BR-05.
- Layer yang dimatikan tidak mengubah logika perhitungan konektivitas atau prioritas.
- Pilihan pengguna dapat dipulihkan saat peta dibuka kembali pada perangkat/sesi yang sama.
- Tata letak panel dapat digunakan pada desktop dan ponsel.
- Basemap, tile, overlay, dan pustaka yang digunakan memiliki lisensi yang memenuhi PRD BR-08 dan dicatat pada dokumentasi proyek.

### Batasan dan hal yang perlu diputuskan developer

- Jangan mengasumsikan CalTopo API atau tile berlisensi bebas untuk digunakan. Pilih sumber data peta/layer yang lisensinya sesuai PRD BR-08.
- Citra satelit, topografi, kontur, atau hillshade hanya ditambahkan jika cakupan Bandung Raya, atribusi, biaya, dan lisensinya sudah dipastikan.
- Kontur dan kemiringan lereng adalah kandidat pengembangan, bukan kebutuhan inti saat ini; evaluasi manfaatnya untuk pemantauan akses dan beban performa sebelum dimasukkan.
- Offline map penuh bukan bagian dari permintaan ini dan bukan perubahan terhadap keputusan bahwa tampilan publik offline cukup menampilkan halaman serta data terakhir tersimpan. Kemampuan unduh area untuk relawan dapat dipertimbangkan sebagai fitur terpisah.
- Permintaan ini menambahkan fleksibilitas tampilan peta; tidak mengubah ruang lingkup pengguna, aturan status, metode prioritas, atau kontrak data yang sudah ditetapkan pada PRD.
