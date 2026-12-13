# Checklist Kepatuhan Guidebook LokaAkses

Dokumen ini memetakan implementasi LokaAkses terhadap kriteria guidebook kompetisi. Status `Siap` berarti dapat diverifikasi dari source code; status `Perlu bukti` membutuhkan artefak atau konfirmasi deployment di luar source code.

| Kriteria | Status | Bukti / tindakan |
|---|---|---|
| Tema ketahanan bencana geologi | Siap | Dashboard konektivitas, data gunung api, gerakan tanah, gempa, dan tsunami |
| Integrasi API MAGMA | Siap | `lib/magma-sync-core.ts`, route `/api/magma/*`, cache snapshot, bearer token server-side |
| Batas request dan cache | Siap | Minimum gap request, login cooldown, cache, stale/expired handling |
| Atribusi MAGMA dan disclaimer | Siap | `SOURCE` dan `DISCLAIMER` pada UI serta SitRep |
| Waktu pembaruan sumber | Siap dengan keterbatasan | Jika endpoint tidak menyediakan waktu, UI menyatakan waktu sumber tidak tersedia; waktu fetch ditampilkan terpisah |
| Data resmi vs hasil estimasi | Siap dengan label | Mode `confirmed` dan `estimated`; hasil model harus selalu diberi label analitik LokaAkses |
| Rahasia API | Siap secara kode | Secret hanya server-side; `.env.example`; verifikasi riwayat repository tetap diperlukan |
| Validasi upload dan input | Siap | Zod, batas ukuran, validasi format gambar, kompresi dan penghapusan EXIF |
| Otorisasi foto laporan | Siap | Pemilik laporan atau admin saja |
| Otorisasi tugas pemeriksaan | Siap sebagian | Tugas harus `OPEN`, region/ruas harus cocok; assignment per relawan belum dimodelkan |
| Dependency vulnerability scan | Perlu bukti | Audit produksi terakhir: 0 kerentanan; simpan output scan sebagai artefak submission |
| Video demo | Perlu bukti | Siapkan URL/file video final |
| Link repository | Perlu bukti | Tambahkan URL repository final pada README submission |
| HTTPS demo | Perlu bukti | Verifikasi URL deployment, mixed content, dan endpoint eksternal |
| Layer peta proprietary | Perlu bukti | Esri/CARTO membutuhkan bukti izin atau harus dinonaktifkan pada submission |
| Lisensi dataset dan layanan | Perlu bukti | Simpan sumber, versi, lisensi, dan izin tertulis bila diperlukan |
| Transfer/IP kompetisi | Perlu konfirmasi | Ikuti ketentuan hukum pada guidebook saat submission |

## Aturan operasional penting

1. Jangan gunakan data dummy MAGMA pada demo atau submission.
2. Jangan menampilkan output model LokaAkses sebagai status atau peringatan resmi PVMBG.
3. Jangan menghapus label stale, expired, atau waktu pembaruan sumber yang tidak tersedia.
4. Pastikan layer Esri/CARTO hanya aktif jika ketentuan lisensinya telah diverifikasi.
