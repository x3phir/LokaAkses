# Informasi Komponen, Dependensi, Dataset, & API Eksternal — LokaAkses

Dokumen ini disusun untuk memenuhi persyaratan pengumpulan Guidebook butir 5 (serta PRD BR-08 dan TRD §16), memuat daftar lengkap **framework, library, SDK, runtime/platform, komponen UI pihak ketiga, API eksternal, dan dataset** yang digunakan oleh LokaAkses beserta **nama, versi terkunci/aktual, sumber, dan jenis lisensinya**.

> **Tanggal verifikasi:** 13 Desember 2026  
> **Metode verifikasi:** Diekstrak langsung dari `package.json`, `package-lock.json`, `node_modules/*/package.json`, serta audit sumber kode (`app/`, `lib/`, `components/`, `scripts/`).

---

## 1. Framework, Library, & SDK Runtime

Seluruh paket di bawah ini berjalan pada aplikasi web Next.js (client dan/atau server) atau dipanggil oleh utilitas runtime.

| Nama | Versi Terkunci (`package.json`) | Sumber | Jenis Lisensi | Peran |
|---|---|---|---|---|
| `next` | `16.5.1` (`^16.5.1`) | https://nextjs.org | MIT | Framework web full-stack (App Router, Server Components, Route Handlers) |
| `react` | `19.2.4` (`^19.2.4`) | https://react.dev | MIT | Pustaka antarmuka pengguna reaktif *(tercatat di `devDependencies` pada `package.json`, dibundel saat runtime)* |
| `react-dom` | `19.2.4` (`^19.2.4`) | https://react.dev | MIT | Renderer DOM untuk React *(tercatat di `devDependencies` pada `package.json`, dibundel saat runtime)* |
| `@supabase/supabase-js` | `2.120.0` (`^2.120.0`) | https://github.com/supabase/supabase-js | MIT | SDK resmi Supabase (PostgreSQL/PostGIS RPC, Auth, Storage privat) |
| `@supabase/ssr` | `0.12.7` (`^0.12.7`) | https://github.com/supabase/ssr | MIT | Integrasi sesi autentikasi Supabase berbasis cookie server-side untuk Next.js |
| `leaflet` | `1.9.4` (`^1.9.4`) | https://leafletjs.com | BSD-2-Clause | Pustaka peta interaktif 2D (Canvas renderer, layer vektor, marker, tile & WMS) |
| `zod` | `4.6.7` (`^4.6.7`) | https://zod.dev | MIT | Validasi skema payload API, query parameter, dan formulir |
| `idb` | `8.0.4` (`^8.0.4`) | https://github.com/jakearchibald/idb | ISC | Pembungkus IndexedDB untuk cache peta offline dan antrean laporan relawan |
| `pdf-lib` | `1.17.1` (`^1.17.1`) | https://pdf-lib.js.org | MIT | Generasi dokumen laporan situasi (SitRep) PDF di sisi server |
| `sharp` | `0.35.6` (`^0.35.6`) | https://sharp.pixelplumbing.com | Apache-2.0 | Validasi gambar unggahan, resize, kompresi ulang JPEG, dan penghapusan metadata EXIF/GPS |
| `motion` | `15.0.2` (`^15.0.2`) | https://github.com/motiondivision/motion | MIT | Animasi UI yang menghormati `prefers-reduced-motion` |
| `lucide-react` | `1.89.0` (`^1.89.0`) | https://lucide.dev | ISC | Pustaka ikon SVG antarmuka |
| `@base-ui/react` | `1.9.0` (`^1.9.0`) | https://base-ui.com | MIT | Primitif komponen UI aksesibel (dipakai oleh komponen UI / shadcn `base-nova`) |
| `radix-ui` | `1.8.4` (`^1.4.3`) | https://radix-ui.com/primitives | MIT | Primitif komponen UI aksesibel *(tercatat di `devDependencies`)* |
| `class-variance-authority` | `0.7.1` (`^0.7.1`) | https://github.com/joe-bell/cva | Apache-2.0 | Pengelolaan varian class komponen UI *(tercatat di `devDependencies`)* |
| `clsx` | `2.1.1` (`^2.1.1`) | https://github.com/lukeed/clsx | MIT | Utilitas penggabungan class kondisional *(tercatat di `devDependencies`)* |
| `tailwind-merge` | `3.7.3` (`^3.6.0`) | https://github.com/dcastil/tailwind-merge | MIT | Penggabungan class Tailwind CSS tanpa konflik *(tercatat di `devDependencies`)* |
| `cn` | `0.5.2` (`^0.5.2`) | https://github.com/shadcn-ui/cn | MIT | Utilitas bantu class name |
| `tw-animate-css` | `1.4.0` (`^1.4.0`) | https://github.com/Wombosvideo/tw-animate-css | MIT | Utilitas animasi CSS untuk Tailwind v4 |
| `server-only` | `0.0.1` (`^0.0.1`) | https://reactjs.org | MIT | Penjaga waktu kompilasi agar modul rahasia/server tidak pernah terbawa ke bundle klien |
| `shadcn` | `4.24.1` (`^4.24.1`) | https://ui.shadcn.com | MIT | CLI registry untuk memasang komponen UI (`@uistacks` & shadcn) |

---

## 2. Dependensi Pengembangan, Build, Styling, & Pengujian (`devDependencies`)

| Nama | Versi Terkunci (`package.json`) | Sumber | Jenis Lisensi | Peran |
|---|---|---|---|---|
| `tailwindcss` | `4.3.5` (`^4.2.0`) | https://tailwindcss.com | MIT | Framework CSS utilitas berbasis design token |
| `@tailwindcss/postcss` | `4.3.5` (`^4.3.5`) | https://tailwindcss.com | MIT | Plugin PostCSS untuk Tailwind CSS v4 |
| `@tailwindcss/cli` | `4.3.5` (`^4.2.0`) | https://tailwindcss.com | MIT | CLI Tailwind CSS (dipakai pada skrip build prototipe UI kit) |
| `typescript` | `7.0.2` (`^7.0.2`) | https://www.typescriptlang.org | Apache-2.0 | Pemeriksaan tipe statis TypeScript |
| `esbuild` | `0.25.12` (`^0.25.0`) | https://github.com/evanw/esbuild | MIT | Bundler cepat untuk skrip CLI (`scripts/sync-magma`, `scripts/run-tests`, `ui-kit/build`) |
| `jsdom` | `26.1.0` (`^26.1.0`) | https://github.com/jsdom/jsdom | MIT | Lingkungan DOM untuk pengujian dan verifikasi prototipe UI kit |
| `@types/leaflet` | `1.9.23` (`^1.9.23`) | https://github.com/DefinitelyTyped/DefinitelyTyped | MIT | Definisi tipe TypeScript untuk Leaflet |
| `@types/node` | `26.6.11` (`^26.6.11`) | https://github.com/DefinitelyTyped/DefinitelyTyped | MIT | Definisi tipe TypeScript untuk Node.js |
| `@types/react` | `19.3.3` (`^19.3.3`) | https://github.com/DefinitelyTyped/DefinitelyTyped | MIT | Definisi tipe TypeScript untuk React |
| `@types/react-dom` | `19.3.0` (`^19.3.0`) | https://github.com/DefinitelyTyped/DefinitelyTyped | MIT | Definisi tipe TypeScript untuk React DOM |

---

## 3. Runtime, Basis Data, & Platform Infrastruktur

| Nama | Versi | Sumber | Jenis Lisensi | Peran |
|---|---|---|---|---|
| Node.js | `22.13.0` (LTS) | https://nodejs.org | MIT | Runtime JavaScript sisi server & eksekusi skrip ingestion/sinkronisasi |
| PostgreSQL (via Supabase) | PostgreSQL 15/16 (dikelola Supabase) | https://www.postgresql.org | PostgreSQL License | Basis data relasional utama (tabel graf jalan, desa, fasilitas, laporan, snapshot MAGMA, audit log, RLS) |
| PostGIS (ekstensi Supabase) | PostGIS 3.x (dikelola Supabase) | https://postgis.net | GPL-2.0-or-later | Ekstensi spasial (`geometry`, indeks GiST, `ST_Intersects`, `ST_DWithin`, `ST_Distance`) |
| Supabase Platform (Auth & Storage) | Managed Cloud / Self-hostable | https://supabase.com | Apache-2.0 (komponen inti open-source) / Supabase Terms of Service (layanan cloud) | Autentikasi pengguna, kebijakan Row Level Security, dan bucket Storage privat (`report-photos`, `magma-private`) |
| Vercel *(opsional deployment)* | Managed Platform (`vercel.json`) | https://vercel.com | Proprietary SaaS | Hosting HTTPS untuk aplikasi Next.js |

---

## 4. Komponen UI Pihak Ketiga & Tipografi

Komponen berikut dipasang sebagai kode sumber langsung melalui registry CLI atau diadaptasi ke dalam direktori `components/`:

| Nama Komponen / Sumber | Versi / Registry | Sumber | Jenis Lisensi | Lokasi di Repositori & Peran |
|---|---|---|---|---|
| **UI Stacks (Tier Gratis)** — 19 komponen + 1 blok layout | Registry `@uistacks` (`uistacks.dev`, gratis) | https://uistacks.dev/r/{name}.json & https://uistacks.dev/blocks/app-shell | MIT | `components/uistacks/` (`alert-banner`, `announcement-pill`, `avatar`, `badge`, `breadcrumbs`, `button`, `copy-field`, `empty-state`, `filter-chips`, `input`, `pagination`, `radio-group`, `skeleton`, `stat-card`, `switch`, `tabs`, `textarea`, `theme-toggle`), `components/ui/approval-request.tsx`, serta adaptasi blok gratis `App shell` pada `components/app-shell.tsx` |
| **shadcn/ui** (`base-nova` style) | CLI `4.24.1` | https://ui.shadcn.com | MIT | `components/ui/button.tsx` & konfigurasi `components.json` |
| **Magic UI** (`ProgressiveBlur`) | Copy-paste component | https://magicui.design | MIT | `components/ui/progressive-blur.tsx` (efek *progressive blur* tepi kontainer) |
| **Tailark Blocks** (`Dusk Call to Action One`) | Adaptasi komponen | https://github.com/tailark/blocks/blob/main/registry/bases/base/dusk/blocks/call-to-action/one.tsx | MIT | `components/landing/closing-cta.tsx` (seksi penutup halaman beranda) |
| **Watermelon UI** (`Feature 2`) | Adaptasi komponen | https://ui.watermelon.sh/block/feature-2 | MIT | `components/landing/feature-block.tsx` (seksi fitur dua kolom halaman beranda) |
| **Komponen utilitas efek UI** (`AnimatedList`, `DitherShader`) | Copy-paste component | `components/ui/animated-list.tsx`, `components/ui/dither-shader.tsx` | MIT (perlu pencatatan atribusi asal apabila dipakai pada produksi) | Komponen efek visual/animasi di `components/ui/` |
| **Geist Font** | Dimuat via `next/font/google` | https://vercel.com/font & https://fonts.google.com/specimen/Geist | SIL Open Font License 1.1 (OFL-1.1) | Font antarmuka utama (`app/layout.tsx`) |
| **Standard 14 PDF Fonts** (`Helvetica`) | Bawaan `pdf-lib` `1.17.1` | https://pdf-lib.js.org | MIT (`pdf-lib`) | Tipografi standar pada ekspor dokumen PDF SitRep (`app/api/sitrep/route.ts`) |

---

## 5. API Eksternal & Layanan Geospasial

Seluruh pemanggilan API berautentikasi (MAGMA v2) dan proksi data eksternal dilakukan di sisi server (`app/api/*`, `lib/*`) dengan caching serta pembatasan jeda permintaan.

| Nama API / Layanan | Versi / Endpoint yang Digunakan | Sumber | Jenis Lisensi / Ketentuan Penggunaan | Peran & Status Pemakaian |
|---|---|---|---|---|
| **MAGMA Indonesia Open API v2 (PVMBG — Badan Geologi, Kementerian ESDM)** | API v2 & Public Geospatial API:<br>- `POST /api/login/stakeholder`<br>- `GET /api/v2/volcano/list/status-date`<br>- `GET /api/v2/volcano/var`<br>- `GET /api/v2/ground-movement/filter`<br>- `GET /api/v2/earthquake-tsunami`<br>- `GET /api/public/geohazard/my-location`<br>- `GET /api/public/geohazard/map-layer/layers`<br>- `GET /api/public/geohazard/map-layer/wms` | https://vsi.esdm.go.id/data (Dokumentasi: https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW) | Akses API Resmi PVMBG / Ketentuan Teknis Panitia Hackathon (server-side only, login maks. 1×/jam dengan token reuse, jeda request ≥ 3 detik, wajib atribusi `MAGMA Indonesia, PVMBG` & penafian bukan kanal peringatan resmi PVMBG) | **Aktif (Inti Runtime)** — Sinkronisasi snapshot gunung api, gerakan tanah, gempa bumi (`lib/magma-sync-core.ts`), cek bahaya titik (`app/api/magma/location/route.ts`), dan proksi WMS (`app/api/magma/wms/route.ts`) |
| **OpenStreetMap Standard Raster Tile Server** | Slippy map tile `/{z}/{x}/{y}.png` (dapat ditimpa via `NEXT_PUBLIC_TILE_URL`) | https://tile.openstreetmap.org | Data: ODbL 1.0; Tile rendering: CC-BY-SA 2.0 (wajib mematuhi OSM Tile Usage Policy & atribusi `© OpenStreetMap contributors`) | **Aktif (Basemap Default)** — Peta dasar jalan utama (`lib/map-layers.ts`) |
| **OpenTopoMap Raster Tiles** | Slippy map tile `/{z}/{x}/{y}.png` | https://opentopomap.org | Style: CC-BY-SA 3.0; Data: OpenStreetMap (ODbL 1.0) & SRTM (Public Domain) | **Opt-in (Basemap Topografi)** — Pilihan peta kontur & relief (`lib/map-layers.ts`) |
| **AWS Open Data Registry — Mapzen Terrarium Elevation Tiles** | Terrarium PNG `z0–z15` (`elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`) | https://registry.opendata.aws/terrain-tiles/ | Open Data (gabungan sumber terbuka/domain publik: SRTM, ALOS, GMTED, ViewfinderPanoramas sesuai atribusi Mapzen/AWS Terrain Tiles) | **Aktif (Proksi Server)** — Di-proxy melalui `app/api/terrain/[z]/[x]/[y]/route.ts` untuk *hillshade*, kemiringan lereng, pita elevasi, dan fallback DEM di `lib/landslide-impact.ts` |
| **Open-Meteo Elevation API** | API v1 (`/v1/elevation`, Copernicus DEM GLO-90) | https://open-meteo.com/en/docs/elevation-api (`https://api.open-meteo.com/v1/elevation`) | Data: Copernicus DEM (CC-BY 4.0); Layanan API: CC-BY 4.0 gratis untuk penggunaan non-komersial *(penggunaan komersial memerlukan lisensi berbayar Open-Meteo)* | **Aktif (Analitik Estimasi Server)** — Pengambilan elevasi & gradien lereng untuk estimasi dampak longsor ke ruas jalan (`lib/landslide-impact.ts`), dengan fallback otomatis ke AWS Terrarium |
| **Esri ArcGIS Online Basemap Services** | `World_Imagery`, `Reference/World_Boundaries_and_Places`, `Canvas/World_Light_Gray_Base`, `Canvas/World_Light_Gray_Reference`, `Canvas/World_Dark_Gray_Base`, `Canvas/World_Dark_Gray_Reference` | https://server.arcgisonline.com/ArcGIS/rest/services/ | **Proprietary — Esri Master License Agreement / ArcGIS Online Terms of Use** *(bukan default submission; wajib verifikasi ketentuan lisensi atau dinonaktifkan bila tidak memenuhi syarat distribusi)* | **Opt-in (Basemap Tambahan)** — Citra satelit, hybrid, dan peta minimalis (`lib/map-layers.ts`) |
| **Overpass API** (`overpass-api.de`, `overpass.kumi.systems`, `maps.mail.ru`) | Overpass QL HTTP Interpreter | https://overpass-api.de/api/interpreter | Layanan: AGPLv3 (server) / Public API; Data keluaran: OpenStreetMap (ODbL 1.0) | **Khusus Ingestion Offline** — Hanya dijalankan lewat `scripts/ingest/*`, tidak pernah dipanggil saat runtime |
| **OpenStreetMap Nominatim API** | Search API `format=jsonv2` | https://nominatim.openstreetmap.org | Layanan: GPLv2 (server) / OSM Nominatim Usage Policy; Data: ODbL 1.0 | **Khusus Ingestion Offline** — Mengambil batas administratif awal pada `scripts/ingest/enrich-bandung-raya.mjs`, tidak dipanggil saat runtime |

---

## 6. Dataset & Sumber Data Geospasial

| Nama Dataset | Versi / Tahun | Sumber | Jenis Lisensi | Peran di LokaAkses |
|---|---|---|---|---|
| **OpenStreetMap — Jaringan Jalan, Permukiman/Desa, Fasilitas Vital (RS & Puskesmas), & Batas Wilayah** | Snapshot ekstraksi 2026 (`data/cisarua-5kec-osm.json`, `data/bandung-raya-osm.json`) | https://www.openstreetmap.org (melalui `scripts/ingest/fetch-osm-cisarua.mjs` & `fetch-osm-bandung.mjs`) | Open Database License (ODbL 1.0) — atribusi `© OpenStreetMap contributors` | Membangun graf jaringan jalan (`road_nodes`, `road_edges`), titik desa (`villages`), dan fasilitas vital awal (`vital_facilities`) |
| **BPS / UN OCHA HDX COD-PS Indonesia (Populasi Administratif)** | 2020 v3 (`idn_admpop_adm2_2020_v3.csv`) & BPS Kabupaten Bandung Barat Dalam Angka | https://data.humdata.org/dataset/7e00297b-7b5b-4a98-932d-509f298fd8a8 | Creative Commons Attribution for Intergovernmental Organisations (CC-BY-IGO) | Kalibrasi total penduduk per kecamatan/kabupaten pada `scripts/ingest/enrich-population-worldpop.mjs` & `fetch-osm-cisarua.mjs` |
| **WorldPop Gridded Population Density (Indonesia)** | 2020, resolusi 1 km UN-adjusted (`idn_pd_2020_1km_UNadj_ASCII_XYZ.zip`) | https://data.worldpop.org/GIS/Population_Density/Global_2000_2020_1km_UNadj/2020/IDN/ | Creative Commons Attribution 4.0 International (CC-BY 4.0) | Distribusi spasial estimasi penduduk per desa/kelurahan (`villages.population_est`) |
| **GeoJSON Batas Kelurahan/Desa Kabupaten Bandung Barat (`jawa-barat-geojson-kelurahan`)** | Branch `main` (`id3217_bandung_barat.geojson`) | https://github.com/BagasAbi/jawa-barat-geojson-kelurahan | Repositori GitHub publik tanpa berkas `LICENSE` eksplisit *(data turunan batas administratif Kemendagri/BPS; disarankan konfirmasi izin/lisensi atau ganti ke sumber resmi BIG/HDX untuk rilis produksi jangka panjang)* | Poligon batas 52 desa pada ingestion koridor Cisarua (`scripts/ingest/fetch-osm-cisarua.mjs`) |
| **GeoJSON Batas Kecamatan Kabupaten Bandung Barat (`idn-geojson`)** | Branch `main` (`districts/32_17.geojson`) | https://github.com/aaronsanger/idn-geojson | Repositori GitHub publik *(sumber turunan batas administratif Indonesia; periksa lisensi repositori hulu untuk redistribusi komersial)* | Poligon batas 5 kecamatan koridor Cisarua (`scripts/ingest/fetch-osm-cisarua.mjs`) |
| **Skenario Demonstrasi Historis Longsor Sadang Mekar 2022** | 6–7 Desember 2022 (`data/demo/sadang-mekar-2022.json`) | Referensi berita publik iNews Jawa Barat (2022-12-07) & arsip berita Kementerian ESDM / Badan Geologi | Referensi metadata publik *(bukan data real-time; hanya untuk mode demonstrasi berlabel eksplisit)* | Narasi & konteks skenario replay demo (`docs/DEMO-REPLAY-SADANG-MEKAR.md`) |

---

## 7. Catatan Kepatuhan Pengumpulan

1. **Keamanan Rahasia:** Seluruh kunci API dan kredensial (`MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`) hanya disimpan di environment variable server (`.env.local`, tercakup `.gitignore`) dan tidak pernah ditulis ke kode sumber atau klien.
2. **Atribusi & Penafian Wajib:** Aplikasi menampilkan atribusi `MAGMA Indonesia, PVMBG`, penafian `Aplikasi ini bukan kanal peringatan resmi PVMBG.`, pemisahan visual antara data resmi vs estimasi LokaAkses, serta indikator kesegaran (`stale` > 30 menit, `expired` > 6 jam).
3. **Catatan Layer & Layanan dengan Syarat Khusus:**
   - **Basemap default** adalah **OpenStreetMap (ODbL 1.0)**; layer **Esri ArcGIS Online** bersifat opt-in dan memiliki ketentuan penggunaan proprietary (non-OSI) sehingga perlu verifikasi ketentuan lisensi atau penonaktifan bila disyaratkan lisensi terbuka penuh.
   - **Open-Meteo Elevation API** berlisensi CC-BY 4.0 untuk penggunaan non-komersial (cocok untuk hackathon/riset; fallback terbuka ke AWS Terrarium Tiles sudah tersedia).
   - **Dataset batas GeoJSON komunitas GitHub** (`BagasAbi/jawa-barat-geojson-kelurahan`, `aaronsanger/idn-geojson`) dipakai pada skrip ingestion offline; untuk produksi jangka panjang disarankan memakai rilis resmi BIG/HDX COD-AB dengan lisensi eksplisit.
