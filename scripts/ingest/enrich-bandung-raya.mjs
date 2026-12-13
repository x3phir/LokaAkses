#!/usr/bin/env node
/**
 * LokaAkses — Enrich Bandung Raya dataset & Supabase database with:
 * 1. Real OpenStreetMap GeoJSON administrative boundaries (`regions.boundary`) for
 *    Kota Bandung (3273), Kabupaten Bandung (3204), and Kabupaten Bandung Barat (3217).
 * 2. Real village/kelurahan population counts (`villages.population_est`) from:
 *    - OpenStreetMap `admin_level=7` / `admin_level=8` relations (ODbL)
 *    - Optional official CSV (`--population-csv path/to/opendata-jabar.csv`)
 * 3. Exact Point-in-Polygon region attribution (`regions` 3273/3204/3217).
 *
 * Usage:
 *   node scripts/ingest/enrich-bandung-raya.mjs
 *   node scripts/ingest/enrich-bandung-raya.mjs --population-csv data/penduduk-jabar.csv
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const BBOX = "-7.22,107.25,-6.68,107.92";
const REGION_QUERIES = [
  { code: "3273", name: "Kota Bandung", q: "Kota Bandung, Jawa Barat, Indonesia" },
  { code: "3204", name: "Kabupaten Bandung", q: "Kabupaten Bandung, Jawa Barat, Indonesia" },
  { code: "3217", name: "Kabupaten Bandung Barat", q: "Kabupaten Bandung Barat, Jawa Barat, Indonesia" },
];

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

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

function normalizeName(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/^(desa|kelurahan|kel\.?|ds\.?)\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function haversine(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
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
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.some((poly) => pointInPolygon(lon, lat, poly));
  }
  return false;
}

async function fetchBoundaries() {
  const boundaries = new Map();
  for (const item of REGION_QUERIES) {
    const url =
      "https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&polygon_threshold=0.0012&limit=1&q=" +
      encodeURIComponent(item.q);
    console.log(`[Boundary] Mengambil poligon ${item.name} (${item.code}) ...`);
    const res = await fetch(url, {
      headers: { "User-Agent": "LokaAkses-Enrich/1.0 (https://openstreetmap.org/copyright)" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Nominatim gagal untuk ${item.name}: HTTP ${res.status}`);
    const list = await res.json();
    const geom = list[0]?.geojson;
    if (!geom || (geom.type !== "Polygon" && geom.type !== "MultiPolygon")) {
      throw new Error(`Poligon GeoJSON tidak ditemukan untuk ${item.name}`);
    }
    boundaries.set(item.code, geom);
    await new Promise((r) => setTimeout(r, 1100)); // Respect Nominatim 1 req/s rate policy
  }
  return boundaries;
}

async function fetchOsmAdminPopulations() {
  const ql = `
    [out:json][timeout:45];
    (
      relation["boundary"="administrative"]["admin_level"~"^(7|8)$"]["population"](${BBOX});
      node["place"~"^(village|suburb|town|quarter)$"]["population"](${BBOX});
    );
    out tags center;
  `;
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  for (const ep of endpoints) {
    try {
      console.log(`[Population] Mengambil tag population OSM (admin_level 7/8) dari ${ep} ...`);
      const res = await fetch(ep, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "LokaAkses-Enrich/1.0",
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(50_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const entries = [];
      for (const el of json.elements ?? []) {
        const name = el.tags?.name;
        const pop = Number(String(el.tags?.population ?? "").replace(/[^\d]/g, ""));
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (!name || !Number.isFinite(pop) || pop <= 0) continue;
        entries.push({ name, norm: normalizeName(name), pop, lat, lon, admin_code: el.tags?.["ref:bps"] ?? null });
      }
      console.log(`[Population] Ditemukan ${entries.length} entri populasi OSM di Bandung Raya.`);
      return entries;
    } catch (err) {
      console.warn(`[Population] Gagal dari ${ep}: ${err.message}`);
    }
  }
  return [];
}

function parseCsvLine(line) {
  const cells = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((ch === "," || ch === ";") && !inQuotes) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function loadPopulationCsv(csvPath) {
  const text = fs.readFileSync(path.resolve(process.cwd(), csvPath), "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#"));
  if (lines.length < 2) return new Map();
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const nameIdx = headers.findIndex((h) =>
    ["kemendagri_nama_desa_kelurahan", "nama_desa_kelurahan", "nama_desa", "nama_kelurahan", "desa", "kelurahan", "name"].includes(h)
  );
  const popIdx = headers.findIndex((h) =>
    ["jumlah_penduduk", "population_est", "penduduk", "total_penduduk", "population", "jiwa"].includes(h)
  );
  const yearIdx = headers.findIndex((h) => ["tahun", "year"].includes(h));
  if (nameIdx < 0 || popIdx < 0) {
    throw new Error("CSV penduduk harus memiliki kolom nama desa/kelurahan dan kolom jumlah_penduduk.");
  }

  // Keep latest year per village name if multiple years exist; sum if split by gender (L/P) within same year
  const byNameYear = new Map();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const norm = normalizeName(cols[nameIdx]);
    const pop = Number(String(cols[popIdx] ?? "").replace(/[^\d]/g, ""));
    const year = yearIdx >= 0 ? Number(cols[yearIdx]) || 0 : 0;
    if (!norm || !Number.isFinite(pop) || pop <= 0) continue;
    const prev = byNameYear.get(norm);
    if (!prev || year > prev.year) {
      byNameYear.set(norm, { year, pop });
    } else if (year === prev.year) {
      prev.pop += pop;
    }
  }
  const map = new Map();
  for (const [k, v] of byNameYear.entries()) map.set(k, v.pop);
  console.log(`[Population CSV] Memuat ${map.size} desa/kelurahan unik dari ${csvPath}.`);
  return map;
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), ".env.local"));
  const args = parseArgs(process.argv.slice(2));
  const datasetPath = path.resolve(process.cwd(), typeof args.input === "string" ? args.input : "data/bandung-raya-osm.json");

  const boundaries = await fetchBoundaries();
  const osmPops = await fetchOsmAdminPopulations();
  const csvPops = typeof args["population-csv"] === "string" ? loadPopulationCsv(args["population-csv"]) : new Map();

  // Build lookup index for OSM populations
  const osmByNorm = new Map();
  for (const entry of osmPops) {
    const arr = osmByNorm.get(entry.norm) ?? [];
    arr.push(entry);
    osmByNorm.set(entry.norm, arr);
  }

  // 1. Update local dataset JSON if present
  if (fs.existsSync(datasetPath)) {
    const doc = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
    for (const reg of doc.regions ?? []) {
      const geom = boundaries.get(String(reg.code));
      if (geom) reg.boundary = geom;
    }
    let matchedPop = 0;
    for (const v of doc.villages ?? []) {
      // Exact point-in-polygon region attribution
      for (const [code, geom] of boundaries.entries()) {
        if (pointInGeometry(v.longitude, v.latitude, geom)) {
          v.region_code = code;
          break;
        }
      }
      const norm = normalizeName(v.name);
      if (csvPops.has(norm)) {
        v.population_est = csvPops.get(norm);
      } else if (v.population_est === null) {
        const candidates = osmByNorm.get(norm) ?? [];
        const near = candidates
          .map((c) => ({ c, d: c.lat && c.lon ? haversine(v.latitude, v.longitude, c.lat, c.lon) : 0 }))
          .sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 4000) {
          v.population_est = near.c.pop;
          if (!v.admin_code && near.c.admin_code) v.admin_code = near.c.admin_code;
        }
      }
      if (v.population_est !== null) matchedPop++;
    }
    fs.writeFileSync(datasetPath, JSON.stringify(doc, null, 2));
    console.log(`[Dataset] ${datasetPath} diperbarui (${matchedPop}/${doc.villages.length} desa memiliki population_est).`);
  }

  // 2. Push boundaries + village updates directly to Supabase
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.log("Catatan: .env.local Supabase belum diatur, pembaruan hanya disimpan ke file JSON lokal.");
    return;
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Fetch existing regions
  const regRes = await db.from("regions").select("id,code,name");
  if (regRes.error) throw regRes.error;
  const regionIdByCode = new Map(regRes.data.map((r) => [String(r.code), r.id]));

  for (const [code, geom] of boundaries.entries()) {
    const upd = await db.from("regions").update({ boundary: geom }).eq("code", code);
    if (upd.error) throw new Error(`Gagal update boundary ${code}: ${upd.error.message}`);
    console.log(`[Supabase] Boundary region ${code} berhasil disimpan.`);
  }

  // Fetch all villages from Supabase & enrich population + exact polygon region_id
  const vilRes = await db.from("villages").select("id,name,region_id,latitude,longitude,population_est,admin_code");
  if (vilRes.error) throw vilRes.error;

  const updates = [];
  let totalWithPop = 0;
  let newlyPopulated = 0;
  let regionCorrected = 0;

  for (const v of vilRes.data) {
    let nextRegionId = v.region_id;
    for (const [code, geom] of boundaries.entries()) {
      if (pointInGeometry(v.longitude, v.latitude, geom)) {
        const mapped = regionIdByCode.get(code);
        if (mapped) nextRegionId = mapped;
        break;
      }
    }

    let nextPop = v.population_est;
    let nextCode = v.admin_code;
    const norm = normalizeName(v.name);
    if (csvPops.has(norm)) {
      nextPop = csvPops.get(norm);
    } else if (nextPop === null) {
      const candidates = osmByNorm.get(norm) ?? [];
      const near = candidates
        .map((c) => ({ c, d: c.lat && c.lon ? haversine(v.latitude, v.longitude, c.lat, c.lon) : 0 }))
        .sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 4000) {
        nextPop = near.c.pop;
        if (!nextCode && near.c.admin_code) nextCode = near.c.admin_code;
      }
    }

    if (nextPop !== null) totalWithPop++;
    if (nextPop !== v.population_est || nextRegionId !== v.region_id || nextCode !== v.admin_code) {
      if (nextPop !== v.population_est && v.population_est === null) newlyPopulated++;
      if (nextRegionId !== v.region_id) regionCorrected++;
      updates.push({
        id: v.id,
        region_id: nextRegionId,
        name: v.name,
        latitude: v.latitude,
        longitude: v.longitude,
        population_est: nextPop,
        admin_code: nextCode,
      });
    }
  }

  for (let i = 0; i < updates.length; i += 200) {
    const chunk = updates.slice(i, i + 200);
    const up = await db.from("villages").upsert(chunk, { onConflict: "id" });
    if (up.error) throw new Error(`Gagal memperbarui villages (${i}): ${up.error.message}`);
  }

  console.log(
    `[Supabase] Selesai! ${updates.length} desa diperbarui (${newlyPopulated} baru mendapat estimasi penduduk, ${regionCorrected} dikoreksi poligon wilayahnya). Total desa dengan populasi: ${totalWithPop}/${vilRes.data.length}.`
  );
}

main().catch((err) => {
  console.error("Enrich gagal:", err.message ?? err);
  process.exit(1);
});
