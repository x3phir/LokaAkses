# LokaAkses — Memilih titik temu dua tim logistik

**Status rancangan.** Naskah ini memakai usulan konsep titik temu dua tim. Aplikasi sudah memiliki graf jalan, fasilitas, perutean, dan pemeriksaan MAGMA per koordinat. Pemilihan dua asal, perbandingan fasilitas, dan pembagian dua rute merupakan alur yang perlu diimplementasikan sebelum naskah ini direkam. Skenario uji di bawah merupakan kriteria penerimaan.

## Alur keputusan

**Situasi.** Tim A membawa logistik dari Cisarua. Tim B berangkat dari Lembang untuk mengambilnya. Koordinator ingin memilih fasilitas yang bisa dicapai kedua kendaraan dan membaca informasi geologi di lokasi serah terima. Contoh mengasumsikan kedua tim berangkat bersamaan.

1. Koordinator memilih titik berangkat Tim A dan Tim B pada jaringan jalan, lalu memilih minimal dua fasilitas aktif untuk dibandingkan.
2. Untuk setiap fasilitas, sistem menghitung rute roda empat dari masing-masing asal. Koordinator melihat dua estimasi waktu. Jika A perlu 15 menit dan B perlu 25 menit, pertemuan paling cepat diperkirakan setelah 25 menit. Angka ini hanya contoh cara membaca hasil. Saat demo, gunakan angka yang muncul. Fasilitas yang tidak terjangkau salah satu tim diberi alasan dan dikeluarkan dari pilihan.
3. Sistem meminta informasi MAGMA untuk koordinat setiap calon fasilitas melalui server. Panel menampilkan koordinat yang diperiksa, keterangan zona sesuai respons, sumber “MAGMA Indonesia, PVMBG”, waktu pengambilan, serta penafian aplikasi. Tampilkan waktu pembaruan sumber jika tersedia. Saat memakai cache, tampilkan umur data dan status kesegarannya. Pemeriksaan berlaku pada titik fasilitas. Kondisi ruas sepanjang perjalanan memerlukan data tersendiri.
4. Koordinator membandingkan waktu bertemu dan keterangan MAGMA, lalu memilih satu fasilitas. Kelas zona yang sama tetap merupakan hasil yang sah. Jika keterangan kosong atau layanan gagal, jelaskan kondisi tersebut dan biarkan koordinator menilai keterbatasan informasi sebelum memilih.
5. Koordinator membagikan rute A ke pengemudi A dan rute B ke pengemudi B. **Alur demo selesai ketika kedua penerima dapat membuka rute dari asal masing-masing ke fasilitas dan koordinat tujuan yang sama.** Serah terima fisik baru dapat dinyatakan selesai setelah ada konfirmasi lapangan.

## Naskah presentasi tiga menit

| Waktu | Aksi di layar | Narasi presenter |
|---|---|---|
| 0:00–0:25 | Perlihatkan Cisarua dan Lembang pada peta. | “Dua tim berangkat dari tempat berbeda untuk serah terima logistik. Saya bertugas memilih lokasi yang bisa dicapai keduanya.” |
| 0:25–0:55 | Pilih dua asal dan dua fasilitas dari dataset. | “Untuk setiap fasilitas, saya ingin tahu berapa lama masing-masing tim harus berkendara. Tim yang tiba terakhir menentukan kapan pertemuan bisa dimulai.” |
| 0:55–1:35 | Buka hasil MAGMA pada salah satu fasilitas. Tunjuk koordinat, sumber dan waktu. | “Ini hasil pemeriksaan MAGMA di titik fasilitas. Keterangan yang saya dapat adalah [baca hasil layar]. Aplikasi mengambilnya pada [waktu].” Jika kosong, ucapkan “Respons untuk titik ini tidak mencantumkan kelas zona.” Jika memakai cache, sebutkan waktunya. |
| 1:35–2:15 | Bandingkan kedua fasilitas. Pilih yang sesuai berdasarkan hasil aktual. | “Untuk bertemu di [fasilitas], Tim A memerlukan sekitar [A] menit dan Tim B [B] menit. Saya memilih lokasi ini karena [alasan berdasarkan waktu, akses, dan informasi yang tersedia].” |
| 2:15–3:00 | Buka hasil bagikan sebagai Tim A lalu Tim B. Perbesar tujuan keduanya. | “Tim A berangkat dari sini, Tim B dari sini. Kedua pengemudi menerima jalur masing-masing dan akan bertemu di fasilitas yang sama.” |

## Flow testing

Untuk uji integrasi, pilih dua asal yang berbeda dan fasilitas di dalam cakupan graf. Catat koordinat yang dikirim, respons MAGMA beserta waktunya, dan tujuan kedua rute. Untuk cabang gangguan layanan, gunakan simulasi kegagalan koneksi di lingkungan uji. Saat merekam demo, tampilkan hasil sumber yang benar-benar tersedia.

| Kasus | Langkah uji | Kriteria lulus |
|---|---|---|
| Dua tim mencapai satu tujuan | Pilih dua asal, bandingkan dua fasilitas terjangkau, pilih satu, lalu buka kedua hasil bagikan di sesi penerima. | Kedua hasil bisa dibuka. Asalnya sesuai tim, tujuan dan koordinat akhirnya sama, serta estimasi tiap tim sesuai rute yang dipilih. |
| Hasil MAGMA per titik | Pilih fasilitas dengan koordinat berbeda, buka hasil masing-masing dan cocokkan dengan respons server. | Lokasi, kelas zona, sumber dan waktu cocok dengan respons titik terkait. Bila kedua respons sama, UI mempertahankan hasil itu. |
| Zona tidak tercantum | Periksa respons berhasil yang tidak berisi kelas zona untuk titik tersebut. | UI menyatakan kelas zona tidak tersedia. Estimasi perjalanan tetap dapat dibandingkan. |
| Salah satu tim tidak memiliki rute | Pilih fasilitas yang terputus dari asal salah satu tim. Ulangi dengan semua pilihan tak terjangkau. | Nama tim yang terhalang terlihat. Fasilitas tersebut tidak dapat dibagikan sebagai titik temu. Jika seluruh pilihan gugur, koordinator dapat mengganti asal atau fasilitas. |
| MAGMA gagal merespons | Uji dengan cache yang masih dapat ditampilkan, lalu ulangi tanpa cache. | Dengan cache, waktu asli dan statusnya terlihat. Tanpa cache, tampil pesan informasi geologi belum tersedia. Dalam kedua kasus aplikasi tidak menyatakan lokasi aman. |
| Koordinator mengganti pilihan | Pilih fasilitas pertama, lalu pilih fasilitas kedua sebelum membagikan. | Koordinat MAGMA dan dua rute yang dibagikan seluruhnya merujuk ke pilihan kedua. |
