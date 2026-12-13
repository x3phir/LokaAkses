# Replay Demo: Longsor Sadang Mekar, Cisarua

## Tujuan

Replay ini mendemonstrasikan alur LokaAkses menggunakan kejadian historis yang terdokumentasi, tanpa menyamarkan data historis sebagai kondisi real-time.

## Sumber kejadian

Untuk kejadian jalan, sumber historis yang dipakai adalah longsor 6 Desember 2022 di Kampung Sukamantri, Desa Sadang Mekar, Kecamatan Cisarua, yang menutup jalan kabupaten penghubung dua desa sehingga kendaraan tidak dapat melintas. Sumber berita mengutip BPBD Kabupaten Bandung Barat:

<https://jabar.inews.id/amp/berita/tebing-8-meter-longsor-jalan-penghubung-2-desa-lumpuh-di-cisarua-kbb/1>

Untuk konteks geologi historis resmi, Badan Geologi/PVMBG mendokumentasikan gerakan tanah Pasirlangu, Cisarua dan menyebut lokasinya berada pada Zona Kerentanan Gerakan Tanah Menengah:

<https://www.esdm.go.id/id/media-center/arsip-berita/longsor-terjang-desa-pasirlangu-badan-geologi-ingatkan-ancaman-longsor-susulan>

Manifest skenario: [data/demo/sadang-mekar-2022.json](../data/demo/sadang-mekar-2022.json)

## Aturan data

- Berita tersebut adalah sumber konteks kejadian jalan, bukan pengganti payload API MAGMA.
- Artikel resmi Badan Geologi/PVMBG menjadi konteks geologi, tetapi tidak boleh diklaim sebagai payload API.
- Jika payload MAGMA historis tersedia, simpan payload asli dan metadata endpoint/tanggalnya.
- Jangan mengarang status gunung api, gempa, zona, atau rekomendasi PVMBG.
- Laporan jalan yang dipakai untuk memperagakan verifikasi harus diberi label `SIMULASI`.
- Banner demo wajib berbunyi: **MODE DEMONSTRASI — DATA HISTORIS DAN LAPORAN SIMULASI, BUKAN KONDISI TERKINI**.

## Urutan demonstrasi

1. Publik membuka peta pada mode `confirmed`.
2. Koordinator membuka skenario historis dan menampilkan konteks kejadian.
3. Sistem/koordinator membuat tugas pemeriksaan dari kandidat ruas yang beririsan dengan data geohazard MAGMA historis.
4. Relawan demo membuka tugas tersebut dan mengirim hasil pemeriksaan lapangan.
5. Laporan tetap `PENDING` dan tidak mengubah peta publik.
6. Koordinator memverifikasi laporan.
7. Peta berubah dan analisis desa/fasilitas terdampak dihitung ulang.
8. Koordinator membuka prioritas pemulihan dan rute alternatif.
9. Koordinator mengekspor SitRep dengan label historis/simulasi.

## Batasan

Skenario ini tidak boleh digunakan untuk menyatakan bahwa kejadian tersebut sedang berlangsung atau bahwa MAGMA menerbitkan peringatan aktif pada tanggal demonstrasi.
