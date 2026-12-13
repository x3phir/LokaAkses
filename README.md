# LokaAkses

Aplikasi web untuk pemantauan konektivitas wilayah dan koordinasi respons bencana. Peta publik menampilkan desa, jaringan jalan, fasilitas vital, kerentanan akses, dan informasi kebencanaan. Relawan dapat mengirim laporan lapangan, sementara koordinator memverifikasi laporan dan mengelola fasilitas serta akun.

## Teknologi

- Next.js App Router, React, TypeScript, Tailwind CSS
- Supabase Auth, PostgreSQL/PostGIS, dan Storage
- Leaflet untuk peta interaktif
- PWA dengan dukungan antrean laporan offline

## Struktur teknis

- `app/` — halaman dan API routes
- `components/` — komponen antarmuka
- `lib/` — autentikasi, akses data, peta, analisis, dan integrasi MAGMA
- `supabase/migrations/` — skema database, fungsi, dan kebijakan akses
- `scripts/` — ingest data, sinkronisasi MAGMA, dan provisioning akun
- `public/` — aset web dan PWA
- `ui-kit/`, `map/`, `index.html` — referensi prototipe

## Konfigurasi

Runtime menggunakan variabel berikut. Nilai rahasia disediakan melalui environment lokal atau environment deployment, tidak disimpan di source control.

| Variabel | Kegunaan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Koneksi Supabase sisi browser/server |
| `SUPABASE_SERVICE_ROLE_KEY` | Operasi server dengan hak istimewa |
| `NEXT_PUBLIC_TILE_URL` | Opsional: endpoint tile peta |
| `NEXT_PUBLIC_TILE_ATTRIBUTION` | Opsional: atribusi sumber tile |
| `MAGMA_BASE_URL` | Opsional: endpoint layanan MAGMA |
| `MAGMA_APP_ID` | Opsional: identitas aplikasi MAGMA |
| `MAGMA_SECRET_KEY` | Opsional: kredensial server MAGMA |
| `CRON_SECRET` | Opsional: autentikasi pemanggilan sinkronisasi terjadwal |

Gunakan `.env.example` sebagai daftar nama variabel. File `.env.local` dan seluruh file environment berisi nilai lokal dikecualikan oleh Git.

## Pengembangan

```sh
npm install
npm run dev
```

Build produksi:

```sh
npm run build
```

Migrasi database berada di `supabase/migrations/`. Skrip operasional dan ingest tersedia sebagai perintah npm di `package.json`.

## Deployment

Aplikasi berjalan di Vercel. Variabel runtime disetel di Project Settings → Environment Variables. Perubahan variabel berlaku setelah deployment baru.

## Dokumentasi beginner

Panduan penggunaan dari sisi pengunjung, relawan, dan koordinator tersedia di [docs/DOKUMENTASI-BEGINNER.md](docs/DOKUMENTASI-BEGINNER.md).

Laporan audit dependensi tersedia di [docs/DEPENDENCY-AUDIT.md](docs/DEPENDENCY-AUDIT.md).
