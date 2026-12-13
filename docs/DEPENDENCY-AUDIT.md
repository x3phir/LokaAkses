# Laporan Audit Dependensi

Tanggal pemeriksaan: 13 Desember 2026  
Perintah: `npm audit --omit=dev`  
Target: dependensi produksi berdasarkan `package-lock.json`

## Hasil

Audit npm selesai tanpa temuan kerentanan pada dependensi produksi:

| Tingkat | Jumlah |
|---|---:|
| Info | 0 |
| Low | 0 |
| Moderate | 0 |
| High | 0 |
| Critical | 0 |
| Total | 0 |

Jumlah dependensi yang diperiksa:

- Produksi: 285
- Development: 214
- Optional: 133
- Total: 544

## Catatan cakupan

Pemeriksaan ini menggunakan `--omit=dev`, sehingga fokusnya adalah dependensi yang dibutuhkan saat aplikasi berjalan di production. Dependensi development tidak menjadi bagian hasil vulnerability produksi, tetapi tetap perlu diperbarui secara berkala.

Audit ini bukan pengganti pemeriksaan keamanan aplikasi, konfigurasi Supabase, secret scanning, atau review kode. Jalankan ulang setelah perubahan besar pada `package.json` atau `package-lock.json`.
