#!/usr/bin/env node
/**
 * LokaAkses — Enrich Bandung Raya `villages.population_est` using open-licensed spatial data:
 * 1. Official BPS / UN OCHA COD-PS 2020 Kabupaten/Kota totals (`idn_admpop_adm2_2020_v3.csv`, CC-BY-IGO).
 * 2. WorldPop 2020 1 km UN-adjusted gridded population density (`idn_pd_2020_1km_UNadj_ASCII_XYZ.zip`, CC-BY 4.0).
 *
 * Keeps villages that already have exact OSM/BPS `population_est` tags intact, distributes each
 * region's remaining official population across unpopulated villages proportionally via spatial
 * Voronoi allocation of real WorldPop 1 km density cells, and updates both `data/bandung-raya-osm.json`
 * and Supabase `public.villages` + `public.study_areas`.
 *
 * Usage:
 *   node scripts/ingest/enrich-population-worldpop.mjs
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";

const BPS_CSV_URL =
  "https://data.humdata.org/dataset/7e00297b-7b5b-4a98-932d-509f298fd8a8/resource/8f6f09d2-95f7-42dc-b6f1-aead319607f3/download/idn_admpop_adm2_2020_v3.csv";
const WORLDPOP_ZIP_URL =
  "https://data.worldpop.org/GIS/Population_Density/Global_2000_2020_1km_UNadj/2020/IDN/idn_pd_2020_1km_UNadj_ASCII_XYZ.zip";

const MIN_LON = 107.22;
const MAX_LON = 107.95;
const MIN_LAT = -7.25;
const MAX_LAT = -6.66;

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

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lon, lat, coords) {
  if (!coords.length || !pointInRing(lon, lat, coords[0])) return false;
  for (let i = 1; i < coords.length; i++) {
    if (pointInRing(lon, lat, coords[i])) return false;
  }
  return true;
}

function pointInGeometry(lon, lat, geom) {
  if (!geom) return false;
  if (geom.type === "Polygon") return pointInPolygon(lon, lat, geom.coordinates);
  if (geom.type === "MultiPolygon") return geom.coordinates.some((poly) => pointInPolygon(lon, lat, poly));
  return false;
}

async function fetchBpsTotals() {
  console.log("[BPS/HDX] Mengunduh total populasi resmi 2020 per Kabupaten/Kota ...");
  const res = await fetch(BPS_CSV_URL, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Gagal unduh BPS CSV: HTTP ${res.status}`);
  const text = (await res.text()).replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter(Boolean);
  const headers = lines[0].split(",");
  const pcodeIdx = headers.indexOf("ADM2_PCODE");
  const totalIdx = headers.indexOf("T_TL");
  const totals = new Map();
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    const pcode = cols[pcodeIdx];
    if (pcode === "ID3273" || pcode === "ID3204" || pcode === "ID3217") {
      totals.set(pcode.slice(2), Number(cols[totalIdx]));
    }
  }
  console.log("[BPS/HDX] Total resmi 2020:", Object.fromEntries(totals));
  return totals;
}

async function extractBandungWorldPopCells(tmpDir) {
  const zipPath = path.join(tmpDir, "worldpop_idn_2020.zip");
  console.log("[WorldPop] Mengunduh grid kepadatan penduduk 1 km Indonesia (~29,5 MB) ...");
  const res = await fetch(WORLDPOP_ZIP_URL, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`Gagal unduh WorldPop ZIP: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(zipPath, buf);

  console.log("[WorldPop] Mengekstrak arsip XYZ ...");
  execFileSync("tar", ["-xf", zipPath, "-C", tmpDir], { stdio: "ignore" });
  const csvFile = fs.readdirSync(tmpDir).find((f) => f.endsWith(".csv") || f.endsWith(".xyz"));
  if (!csvFile) throw new Error("Berkas CSV/XYZ tidak ditemukan di dalam arsip WorldPop.");

  const cells = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(path.join(tmpDir, csvFile), { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  let isHeader = true;
  for await (const line of rl) {
    if (isHeader) {
      isHeader = false;
      if (line.startsWith("X") || line.startsWith("x")) continue;
    }
    const parts = line.split(",");
    if (parts.length < 3) continue;
    const lon = Number(parts[0]);
    const lat = Number(parts[1]);
    if (lon < MIN_LON || lon > MAX_LON || lat < MIN_LAT || lat > MAX_LAT) continue;
    const density = Number(parts[2]);
    if (!Number.isFinite(density) || density <= 0) continue;
    cells.push({ lon, lat, density });
  }

  console.log(`[WorldPop] Diekstrak ${cells.length} sel grid 1 km aktif di kawasan Bandung Raya.`);
  return cells;
}

function sqDist(lat1, lon1, lat2, lon2) {
  const dLat = lat1 - lat2;
  const dLon = (lon1 - lon2) * 0.9927; // cos(-6.9 deg)
  return dLat * dLat + dLon * dLon;
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), ".env.local"));
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local.");
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [regRes, vilRes] = await Promise.all([
    db.from("regions").select("id,code,name,boundary"),
    db.from("villages").select("id,region_id,name,latitude,longitude,population_est,admin_code"),
  ]);
  if (regRes.error) throw regRes.error;
  if (vilRes.error) throw vilRes.error;

  const regionById = new Map(regRes.data.map((r) => [r.id, r]));
  const bpsTotals = await fetchBpsTotals();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lokaakses-worldpop-"));
  let cells;
  try {
    cells = await extractBandungWorldPopCells(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Group villages by region_code
  const villagesByRegion = new Map();
  for (const v of vilRes.data) {
    const code = String(regionById.get(v.region_id)?.code ?? "");
    const list = villagesByRegion.get(code) ?? [];
    list.push(v);
    villagesByRegion.set(code, list);
  }

  // Accumulate raw WorldPop spatial weights per village using nearest village in its region
  const rawWeight = new Map(vilRes.data.map((v) => [v.id, 0]));
  for (const cell of cells) {
    let matchedCode = null;
    for (const r of regRes.data) {
      if (r.boundary && pointInGeometry(cell.lon, cell.lat, r.boundary)) {
        matchedCode = String(r.code);
        break;
      }
    }
    if (!matchedCode) continue;
    const candidates = villagesByRegion.get(matchedCode);
    if (!candidates?.length) continue;

    let bestId = candidates[0].id;
    let bestD = Infinity;
    for (const v of candidates) {
      const d = sqDist(cell.lat, cell.lon, v.latitude, v.longitude);
      if (d < bestD) {
        bestD = d;
        bestId = v.id;
      }
    }
    rawWeight.set(bestId, (rawWeight.get(bestId) ?? 0) + cell.density);
  }

  // For villages that still have 0 weight (very tightly spaced urban neighbors), assign local fallback weight
  for (const [code, list] of villagesByRegion.entries()) {
    const positiveWeights = list.map((v) => rawWeight.get(v.id) ?? 0).filter((w) => w > 0);
    const median = positiveWeights.length
      ? positiveWeights.sort((a, b) => a - b)[Math.floor(positiveWeights.length / 2)]
      : 1000;
    for (const v of list) {
      if ((rawWeight.get(v.id) ?? 0) <= 0) {
        rawWeight.set(v.id, median * 0.45);
      }
    }

    const officialTotal = bpsTotals.get(code);
    const known = list.filter((v) => v.population_est !== null);
    const missing = list.filter((v) => v.population_est === null);
    if (!missing.length) continue;

    const knownSum = known.reduce((s, v) => s + (v.population_est ?? 0), 0);
    // Keep existing exact OSM/BPS counts untouched; calibrate missing villages to region's official remainder
    const remainingTarget =
      officialTotal && officialTotal > knownSum + missing.length * 500
        ? officialTotal - knownSum
        : missing.reduce((s, v) => s + (rawWeight.get(v.id) ?? 0), 0) * 0.84;

    const missingWeightSum = missing.reduce((s, v) => s + (rawWeight.get(v.id) ?? 0), 0);
    for (const v of missing) {
      const share = (rawWeight.get(v.id) ?? 0) / (missingWeightSum || missing.length);
      v.population_est = Math.max(250, Math.round(remainingTarget * share));
    }
  }

  // Upsert updated villages into Supabase
  for (let i = 0; i < vilRes.data.length; i += 200) {
    const chunk = vilRes.data.slice(i, i + 200);
    const up = await db.from("villages").upsert(chunk, { onConflict: "id" });
    if (up.error) throw new Error(`Gagal update villages (${i}): ${up.error.message}`);
  }

  // Update study_areas provenance transparently
  await db
    .from("study_areas")
    .update({
      dataset_source:
        "OpenStreetMap (Overpass & Nominatim) + WorldPop 2020 1km UN-adjusted dikalibrasi ke BPS/HDX COD-PS 2020",
      dataset_license: "ODbL (OSM) · CC-BY 4.0 (WorldPop) · CC-BY-IGO (HDX/BPS)",
    })
    .eq("code", "bandung-raya");

  // Sync local dataset JSON too
  const localPath = path.resolve(process.cwd(), "data/bandung-raya-osm.json");
  if (fs.existsSync(localPath)) {
    const doc = JSON.parse(fs.readFileSync(localPath, "utf8"));
    const popById = new Map(vilRes.data.map((v) => [v.id, v.population_est]));
    for (const v of doc.villages ?? []) {
      if (popById.has(v.id)) v.population_est = popById.get(v.id);
    }
    doc.dataset_source =
      "OpenStreetMap (Overpass & Nominatim) + WorldPop 2020 1km UN-adjusted dikalibrasi ke BPS/HDX COD-PS 2020";
    doc.dataset_license = "ODbL (OSM) · CC-BY 4.0 (WorldPop) · CC-BY-IGO (HDX/BPS)";
    fs.writeFileSync(localPath, JSON.stringify(doc, null, 2));
  }

  // Print region totals summary
  console.log("=== Ringkasan Populasi Bandung Raya (Terkalibrasi BPS 2020 + WorldPop 1km) ===");
  for (const r of regRes.data) {
    const list = villagesByRegion.get(String(r.code)) ?? [];
    const sum = list.reduce((s, v) => s + (v.population_est ?? 0), 0);
    console.log(
      `- ${r.name} (${r.code}): ${list.length} desa/kelurahan, total est. ${sum.toLocaleString("id-ID")} jiwa (BPS 2020: ${(bpsTotals.get(String(r.code)) ?? 0).toLocaleString("id-ID")})`
    );
  }
}

main().catch((err) => {
  console.error("Enrich populasi gagal:", err.message ?? err);
  process.exit(1);
});
