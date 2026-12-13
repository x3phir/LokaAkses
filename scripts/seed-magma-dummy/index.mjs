#!/usr/bin/env node
/**
 * LokaAkses — Seed DUMMY / SIMULASI snapshot MAGMA Indonesia mengikuti struktur persis
 * dokumentasi resmi "MAGMA - OPEN API v2 (Public)" (PVMBG):
 *   - volcano_status  <- GET /api/v2/volcano/list/status-date + GET /api/v2/volcano/var/:code (TPR, PAP, GUN)
 *   - ground_movement <- GET /api/v2/ground-movement/filter (Bandung Raya)
 *   - earthquake      <- GET /api/v2/earthquake-tsunami/filter (Jawa Barat / Bandung)
 *
 * PENTING: Data ini adalah DUMMY SIMULASI PENGEMBANGAN (berlabel eksplisit [SIMULASI]),
 * bukan peringatan resmi PVMBG. Jalankan `--clear` sebelum memakai adapter produksi MAGMA.
 *
 * Usage:
 *   node scripts/seed-magma-dummy/index.mjs
 *   node scripts/seed-magma-dummy/index.mjs --clear
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function circlePolygon(centerLon, centerLat, radiusKm, points = 24) {
  const coords = [];
  const latRad = (centerLat * Math.PI) / 180;
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const dLat = (radiusKm / 111.32) * Math.sin(angle);
    const dLon = (radiusKm / (111.32 * Math.cos(latRad))) * Math.cos(angle);
    coords.push([Number((centerLon + dLon).toFixed(6)), Number((centerLat + dLat).toFixed(6))]);
  }
  return { type: "Polygon", coordinates: [coords] };
}

function sha256(obj) {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

function wibDateTime(date) {
  const wib = new Date(date.getTime() + 7 * 3600_000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mi = String(wib.getUTCMinutes()).padStart(2, "0");
  const ss = String(wib.getUTCSeconds()).padStart(2, "0");
  return {
    dateOnly: `${yyyy}-${mm}-${dd}`,
    localDatetime: `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`,
    isoDatetime: `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`,
    noticeNumber: `${yyyy}${mm}${dd}0600`,
  };
}

loadDotEnv(path.resolve(process.cwd(), ".env.local"));

const isClear = process.argv.includes("--clear");
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error("Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local.");
  process.exit(1);
}

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

if (isClear) {
  const del = await db.from("magma_snapshots").delete().gte("id", 0);
  if (del.error) {
    console.error("Gagal menghapus snapshot MAGMA:", del.error.message);
    process.exit(1);
  }
  console.log("Seluruh snapshot & zona dummy MAGMA berhasil dibersihkan.");
  process.exit(0);
}

const now = new Date();
const sourceTime = new Date(now.getTime() - 12 * 60_000);
const t = wibDateTime(sourceTime);
const fetchedAt = now.toISOString();
const expiresAt = new Date(now.getTime() + 5 * 3_600_000).toISOString();

// 1. volcano_status — Mengikuti struktur resmi:
//    GET /api/v2/volcano/list/status-date + GET /api/v2/volcano/var/:code (TPR, PAP, GUN)
const volcanoPayload = {
  _simulation: true,
  _notice: "DATA DUMMY SIMULASI PENGEMBANGAN (STRUKTUR MAGMA API v2) — BUKAN PERINGATAN RESMI PVMBG",
  source_endpoints: [
    "/api/v2/volcano/list/status-date",
    "/api/v2/volcano/var/TPR",
    "/api/v2/volcano/var/PAP",
    "/api/v2/volcano/var/GUN",
  ],
  status_summary: {
    url: "https://vsi.esdm.go.id",
    latest: [
      {
        level: 2,
        status: "Level II (Waspada)",
        jumlah: 1,
        daftar_gunungapi: [{ name: "Tangkuban Parahu [SIMULASI]", date: t.dateOnly }],
      },
      {
        level: 1,
        status: "Level I (Normal)",
        jumlah: 2,
        daftar_gunungapi: [
          { name: "Papandayan [SIMULASI]", date: t.dateOnly },
          { name: "Guntur [SIMULASI]", date: t.dateOnly },
        ],
      },
    ],
  },
  data: [
    {
      gunung_api: {
        code: "TPR",
        nama: "Tangkuban Parahu [SIMULASI]",
        deskripsi:
          "Terletak di Kab/Kota KABUPATEN SUBANG, KABUPATEN BANDUNG BARAT, Jawa Barat dengan posisi geografis di Latitude -6.77°LU, Longitude 107.60°BT dan memiliki ketinggian 2084.0 mdpl",
        status: 2,
        koordinat: { latitude: -6.77, longitude: 107.6 },
        elevation: 2084,
      },
      laporan_terakhir: {
        noticenumber: t.noticeNumber,
        tanggal: t.dateOnly,
        dibuat_oleh: "Pos Pengamatan G. Tangkuban Parahu [SIMULASI]",
        visual: {
          deskripsi:
            "Gunung api terlihat jelas hingga tertutup kabut 0-II. Asap kawah utama berwarna putih dengan intensitas tipis tinggi sekitar 50-100 meter di atas puncak [SIMULASI].",
          lainnya: "Nihil",
          foto: "",
        },
        klimatologi: {
          deskripsi:
            "Cuaca berawan hingga hujan ringan, angin lemah ke arah selatan dan tenggara. Suhu udara sekitar 16.5-21.0°C. Kelembaban 78.0-92.0%.",
        },
        gempa: {
          deskripsi: [
            "12 kali gempa Hembusan dengan amplitudo 2.0-8.0 mm dan lama gempa 10.0-22.0 detik [SIMULASI].",
            "3 kali gempa Low Frequency dengan amplitudo 4.0-9.0 mm dan lama gempa 8.0-14.0 detik [SIMULASI].",
          ],
          grafik: "",
        },
        rekomendasi:
          "[SIMULASI] 1. Masyarakat di sekitar G. Tangkuban Parahu dan pengunjung/wisatawan tidak diperbolehkan mendekati dasar kawah aktif dalam radius 1.5 km dari pusat kawah Ratu dan Upas. 2. Pantau terus informasi resmi PVMBG melalui kanal MAGMA Indonesia.",
      },
      url: `https://vsi.esdm.go.id/data/api/v2/volcano/var/TPR/${t.noticeNumber}`,
      share: {
        url: "https://magma.esdm.go.id",
        description: `[SIMULASI] Laporan Aktivitas Gunung Api Tangkuban Parahu Tanggal ${t.dateOnly}.`,
        photo: "",
      },
    },
    {
      gunung_api: {
        code: "PAP",
        nama: "Papandayan [SIMULASI]",
        deskripsi:
          "Terletak di Kab/Kota KABUPATEN GARUT, Jawa Barat dengan posisi geografis di Latitude -7.32°LU, Longitude 107.73°BT dan memiliki ketinggian 2665.0 mdpl",
        status: 1,
        koordinat: { latitude: -7.32, longitude: 107.73 },
        elevation: 2665,
      },
      laporan_terakhir: {
        noticenumber: t.noticeNumber,
        tanggal: t.dateOnly,
        dibuat_oleh: "Pos Pengamatan G. Papandayan [SIMULASI]",
        visual: {
          deskripsi: "Gunung api terlihat jelas hingga berkabut. Asap kawah tidak teramati [SIMULASI].",
          lainnya: "Nihil",
          foto: "",
        },
        klimatologi: {
          deskripsi: "Cuaca cerah hingga berawan, angin lemah ke arah barat daya.",
        },
        gempa: {
          deskripsi: ["2 kali gempa Tektonik Jauh dengan amplitudo 3.0 mm [SIMULASI]."],
          grafik: "",
        },
        rekomendasi:
          "[SIMULASI] Masyarakat dan pengunjung agar tidak mendekati kawah aktif dalam radius 500 meter.",
      },
      url: `https://vsi.esdm.go.id/data/api/v2/volcano/var/PAP/${t.noticeNumber}`,
      share: {
        url: "https://magma.esdm.go.id",
        description: `[SIMULASI] Laporan Aktivitas Gunung Api Papandayan Tanggal ${t.dateOnly}.`,
        photo: "",
      },
    },
  ],
  meta: { total: 2, current_page: 1, per_page: 15 },
};

// 2. ground_movement — Mengikuti struktur resmi:
//    GET /api/v2/ground-movement (daftar tanggapan gerakan tanah)
const groundMovementPayload = {
  _simulation: true,
  _notice: "DATA DUMMY SIMULASI PENGEMBANGAN (STRUKTUR MAGMA API v2) — BUKAN PERINGATAN RESMI PVMBG",
  source_endpoints: ["/api/v2/ground-movement/filter"],
  data: [
    {
      id: "11111111-1111-4111-8111-111111111101",
      judul:
        "[SIMULASI] Tanggapan Kejadian Gerakan Tanah di Koridor Lembang - Cikole, Kecamatan Lembang, Kabupaten Bandung Barat, Provinsi Jawa Barat",
      pelapor: "Tim Tanggap Darurat Gerakan Tanah PVMBG [SIMULASI]",
      local_datetime: t.localDatetime,
      updated_at: t.localDatetime,
      time_zone: "WIB",
      iso_datetime: t.isoDatetime,
      latitude: -6.8125,
      longitude: 107.6195,
      provinsi: "JAWA BARAT",
      kabupaten_kota: "KABUPATEN BANDUNG BARAT",
      kecamatan: "LEMBANG",
      kelurahan: "CIKOLE",
      deskripsi:
        "[SIMULASI] Terjadi gerakan tanah tipe longsoran bahan rombakan pada tebing jalan penghubung koridor Lembang - Cikole setelah curah hujan berintensitas tinggi.",
      kerentanan:
        "Berdasarkan Peta Zona Kerentanan Gerakan Tanah Kabupaten Bandung Barat, lokasi berada pada Zona Kerentanan Gerakan Tanah Menengah hingga Tinggi.",
      rekomendasi:
        "[SIMULASI] 1. Meningkatkan kewaspadaan pengguna jalan pada ruas lereng curam saat hujan deras. 2. Melakukan pembersihan material longsoran dan perbaikan saluran drainase permukaan.",
      url: "https://vsi.esdm.go.id/data/api/v2/ground-movement/11111111-1111-4111-8111-111111111101",
      thumbnail: null,
      share: {
        url: "https://magma.esdm.go.id",
        description: "[SIMULASI] Tanggapan Gerakan Tanah Kecamatan Lembang, Kabupaten Bandung Barat.",
      },
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      judul:
        "[SIMULASI] Tanggapan Kejadian Gerakan Tanah di Koridor Ciwidey - Pasirjambu, Kecamatan Ciwidey, Kabupaten Bandung, Provinsi Jawa Barat",
      pelapor: "Tim Tanggap Darurat Gerakan Tanah PVMBG [SIMULASI]",
      local_datetime: t.localDatetime,
      updated_at: t.localDatetime,
      time_zone: "WIB",
      iso_datetime: t.isoDatetime,
      latitude: -7.112,
      longitude: 107.441,
      provinsi: "JAWA BARAT",
      kabupaten_kota: "KABUPATEN BANDUNG",
      kecamatan: "CIWIDEY",
      kelurahan: "CIWIDEY",
      deskripsi:
        "[SIMULASI] Longsoran lereng tebing menimbun sebagian bahu jalan penghubung akses desa di selatan Ciwidey menuju fasilitas kesehatan terdekat.",
      kerentanan:
        "Lokasi berada pada Zona Kerentanan Gerakan Tanah Menengah dengan kemiringan lereng curam (>25°).",
      rekomendasi:
        "[SIMULASI] 1. Pemasangan rambu peringatan rawan longsor pada ruas terdampak. 2. Pemeriksaan kestabilan lereng sebelum pembukaan penuh arus kendaraan roda empat.",
      url: "https://vsi.esdm.go.id/data/api/v2/ground-movement/11111111-1111-4111-8111-111111111102",
      thumbnail: null,
      share: {
        url: "https://magma.esdm.go.id",
        description: "[SIMULASI] Tanggapan Gerakan Tanah Kecamatan Ciwidey, Kabupaten Bandung.",
      },
    },
  ],
  links: {
    first: "https://vsi.esdm.go.id/data/api/v2/ground-movement?page=1",
    last: "https://vsi.esdm.go.id/data/api/v2/ground-movement?page=1",
    prev: null,
    next: null,
  },
  meta: { total: 2, current_page: 1, last_page: 1, per_page: 15 },
};

// 3. earthquake — Mengikuti struktur resmi:
//    GET /api/v2/earthquake-tsunami (daftar kajian gempa bumi)
const earthquakePayload = {
  _simulation: true,
  _notice: "DATA DUMMY SIMULASI PENGEMBANGAN (STRUKTUR MAGMA API v2) — BUKAN PERINGATAN RESMI PVMBG",
  source_endpoints: ["/api/v2/earthquake-tsunami/filter"],
  data: [
    {
      id: "22222222-2222-4222-8222-222222222201",
      judul: `[SIMULASI] ANALISIS GEOLOGI KEJADIAN GEMPA BUMI DI 18 KM TENGGARA KABUPATEN BANDUNG TANGGAL ${t.dateOnly}`,
      deskripsi:
        "<p>[SIMULASI] Gempa bumi tektonik kerak dangkal terjadi di wilayah Tenggara Kabupaten Bandung. Guncangan dirasakan ringan hingga sedang di sebagian wilayah Bandung Raya (II-III MMI).</p>",
      rekomendasi:
        "<p>[SIMULASI] 1. Masyarakat diimbau tetap tenang dan mengikuti arahan petugas BPBD setempat. 2. Waspadai potensi gerakan tanah susulan pada lereng curam setelah hujan deras.</p>",
      date: t.localDatetime,
      local_datetime: t.localDatetime,
      time_zone: "WIB",
      magnitude: 4.1,
      kedalaman: 10,
      latitude: -7.15,
      longitude: 107.68,
      lokasi: "KABUPATEN BANDUNG - JAWA BARAT",
      kota_terdekat: "18 km Tenggara KABUPATEN BANDUNG",
      zone: "WIB",
      intensitas: "II-III MMI",
      berpotensi_tsunami: false,
      url: "https://vsi.esdm.go.id/data/api/v2/earthquake-tsunami/22222222-2222-4222-8222-222222222201",
      thumbnail: null,
      share: {
        url: "https://magma.esdm.go.id",
        description: `[SIMULASI] ANALISIS GEOLOGI KEJADIAN GEMPA BUMI DI 18 KM TENGGARA KABUPATEN BANDUNG TANGGAL ${t.dateOnly}`,
      },
    },
  ],
  links: {
    first: "https://vsi.esdm.go.id/data/api/v2/earthquake-tsunami?page=1",
    last: "https://vsi.esdm.go.id/data/api/v2/earthquake-tsunami?page=1",
    prev: null,
    next: null,
  },
  meta: { total: 1, current_page: 1, last_page: 1, per_page: 15 },
};

// Replace previous snapshots/zones cleanly
await db.from("hazard_zones").update({ is_active: false }).eq("is_active", true);

const snapshots = [
  { endpoint_key: "volcano_status", payload_json: volcanoPayload },
  { endpoint_key: "ground_movement", payload_json: groundMovementPayload },
  { endpoint_key: "earthquake", payload_json: earthquakePayload },
];

const insertedByKey = new Map();
for (const snap of snapshots) {
  const res = await db
    .from("magma_snapshots")
    .insert({
      endpoint_key: snap.endpoint_key,
      payload_json: snap.payload_json,
      payload_hash: sha256(snap.payload_json),
      source_updated_at: sourceTime.toISOString(),
      fetched_at: fetchedAt,
      expires_at: expiresAt,
    })
    .select("id")
    .single();
  if (res.error) {
    console.error(`Gagal insert snapshot ${snap.endpoint_key}:`, res.error.message);
    process.exit(1);
  }
  insertedByKey.set(snap.endpoint_key, res.data.id);
}

// Derive hazard_zones following TRD §5.3 & ERD §3:
// - VOLCANO_RADIUS (OFFICIAL_AREA): radius 1.5 km from TPR coordinate (-6.77, 107.60)
// - GROUND_MOVEMENT (CHECK_AREA): check area around each ground-movement coordinate (not official polygon boundary)
const zones = [
  {
    snapshot_id: insertedByKey.get("volcano_status"),
    hazard_type: "VOLCANO_RADIUS",
    zone_kind: "OFFICIAL_AREA",
    source_ref: `TPR:${t.noticeNumber}`,
    label: "[SIMULASI] Radius 1,5 km Kawah G. Tangkuban Parahu (TPR)",
    official_level_raw: "Level II (Waspada) [SIMULASI]",
    is_active: true,
    geometry: circlePolygon(107.6, -6.77, 1.5),
  },
  {
    snapshot_id: insertedByKey.get("ground_movement"),
    hazard_type: "GROUND_MOVEMENT",
    zone_kind: "CHECK_AREA",
    source_ref: "11111111-1111-4111-8111-111111111101",
    label: "[SIMULASI] Area Pemeriksaan Gerakan Tanah Lembang - Cikole",
    official_level_raw: "Menengah-Tinggi [SIMULASI]",
    is_active: true,
    geometry: circlePolygon(107.6195, -6.8125, 1.8),
  },
  {
    snapshot_id: insertedByKey.get("ground_movement"),
    hazard_type: "GROUND_MOVEMENT",
    zone_kind: "CHECK_AREA",
    source_ref: "11111111-1111-4111-8111-111111111102",
    label: "[SIMULASI] Area Pemeriksaan Gerakan Tanah Ciwidey",
    official_level_raw: "Menengah [SIMULASI]",
    is_active: true,
    geometry: circlePolygon(107.441, -7.112, 1.5),
  },
];

const zoneRes = await db.from("hazard_zones").insert(zones);
if (zoneRes.error) {
  console.error("Gagal insert hazard_zones dummy:", zoneRes.error.message);
  process.exit(1);
}

console.log(
  `Berhasil mengisi 3 snapshot dummy sesuai kontrak MAGMA API v2 (TPR/PAP, Gerakan Tanah, Gempa Bumi) & ${zones.length} zona bahaya [SIMULASI] (berlaku hingga ${expiresAt}).`
);
