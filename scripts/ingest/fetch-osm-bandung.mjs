#!/usr/bin/env node
/**
 * LokaAkses — Fetch real OpenStreetMap (ODbL) road network, villages, and vital facilities
 * for Bandung Raya (Kota Bandung 3273, Kabupaten Bandung 3204, Kabupaten Bandung Barat 3217)
 * via Overpass API, splitting ways properly at intersections and writing a licensed dataset JSON
 * compatible with `scripts/ingest/index.mjs`.
 *
 * Usage:
 *   node scripts/ingest/fetch-osm-bandung.mjs --out data/bandung-raya-osm.json
 */
import fs from "node:fs";
import path from "node:path";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

// Bandung Raya bounding box: South, West, North, East
const BBOX = "-7.22,107.25,-6.68,107.92";

// Approximate reference polygons / anchors for fallback region attribution when OSM boundary isn't matched
const REGION_CENTERS = [
  { code: "3273", name: "Kota Bandung", lat: -6.9175, lon: 107.6191 },
  { code: "3204", name: "Kabupaten Bandung", lat: -7.0253, lon: 107.5198 },
  { code: "3217", name: "Kabupaten Bandung Barat", lat: -6.8452, lon: 107.4926 },
];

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

async function queryOverpass(ql, label) {
  let lastErr;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      console.log(`[OSM] Mengambil ${label} dari ${endpoint} ...`);
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "LokaAkses-Ingest/1.0 (https://openstreetmap.org/copyright)",
        },
        body: `data=${encodeURIComponent(ql)}`,
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 140)}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      console.warn(`[OSM] Gagal dari ${endpoint}: ${err.message}`);
    }
  }
  throw new Error(`Semua endpoint Overpass gagal untuk ${label}: ${lastErr?.message}`);
}

function normalizeHighway(raw) {
  if (!raw) return null;
  return raw.replace(/_link$/, "");
}

function classifyRegion(lat, lon, tags = {}) {
  const hint = `${tags["addr:city"] ?? ""} ${tags["is_in:county"] ?? ""} ${tags["is_in"] ?? ""}`.toLowerCase();
  if (hint.includes("bandung barat")) return "3217";
  if (hint.includes("kota bandung")) return "3273";
  if (hint.includes("kabupaten bandung")) return "3204";

  // Geographic heuristic for Bandung Raya:
  // Kota Bandung core bbox roughly lat [-6.968, -6.860], lon [107.548, 107.738]
  if (lat >= -6.968 && lat <= -6.860 && lon >= 107.548 && lon <= 107.738) {
    return "3273";
  }
  // Kabupaten Bandung Barat lies north-west & west of Kota Bandung (Lembang, Cisarua, Padalarang, Batujajar, Cililin, Cipatat)
  if (lat > -6.860 || (lon < 107.548 && lat > -7.02)) {
    return "3217";
  }
  // Otherwise Kabupaten Bandung (Soreang, Baleendah, Banjaran, Ciwidey, Pangalengan, Majalaya, Cicalengka, Rancaekek)
  return "3204";
}

function haversine(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outPath = path.resolve(process.cwd(), typeof args.out === "string" ? args.out : "data/bandung-raya-osm.json");

  // 1. Fetch arterial & collector road network (trunk, primary, secondary, tertiary + links)
  const roadsQl = `
    [out:json][timeout:60];
    (
      way["highway"~"^(trunk|primary|secondary|tertiary)(_link)?$"]["access"!~"^(private|no)$"](${BBOX});
    );
    (._;>;);
    out body;
  `;
  const roadData = await queryOverpass(roadsQl, "jaringan jalan utama & kolektor");

  const osmNodes = new Map();
  const osmWays = [];
  for (const el of roadData.elements ?? []) {
    if (el.type === "node" && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
      osmNodes.set(el.id, { lat: el.lat, lon: el.lon });
    } else if (el.type === "way" && Array.isArray(el.nodes) && el.nodes.length >= 2) {
      osmWays.push(el);
    }
  }

  // Count node usage across ways to detect real intersections
  const nodeUsage = new Map();
  for (const way of osmWays) {
    for (let i = 0; i < way.nodes.length; i++) {
      const nid = way.nodes[i];
      nodeUsage.set(nid, (nodeUsage.get(nid) ?? 0) + 1);
    }
  }

  // Split every OSM way at intersections so the resulting graph is topologically connected
  const roads = [];
  for (const way of osmWays) {
    const highway = normalizeHighway(way.tags?.highway);
    if (!highway) continue;
    const wayName = way.tags?.name ?? way.tags?.ref ?? null;
    const nids = way.nodes;

    let segStart = 0;
    for (let i = 1; i < nids.length; i++) {
      const isEnd = i === nids.length - 1;
      const isIntersection = (nodeUsage.get(nids[i]) ?? 0) > 1;
      if (!isEnd && !isIntersection) continue;

      const slice = nids.slice(segStart, i + 1);
      const coords = [];
      for (const id of slice) {
        const pt = osmNodes.get(id);
        if (pt) coords.push([Number(pt.lon.toFixed(6)), Number(pt.lat.toFixed(6))]);
      }
      if (coords.length >= 2) {
        const mid = coords[Math.floor(coords.length / 2)];
        roads.push({
          region_code: classifyRegion(mid[1], mid[0], way.tags),
          name: wayName,
          highway_type: highway,
          geometry: { type: "LineString", coordinates: coords },
        });
      }
      segStart = i;
    }
  }

  // 2. Fetch villages / kelurahan / kecamatan settlements & vital facilities (hospitals + puskesmas)
  const poiQl = `
    [out:json][timeout:60];
    (
      node["place"~"^(village|suburb|town)$"]["name"](${BBOX});
      nwr["amenity"="hospital"]["name"](${BBOX});
      nwr["amenity"~"^(clinic|doctors|hospital)$"]["name"~"Puskesmas",i](${BBOX});
    );
    out center;
  `;
  const poiData = await queryOverpass(poiQl, "desa/kelurahan dan fasilitas kesehatan");

  const seenVillages = new Set();
  const villages = [];
  const seenFacilities = new Set();
  const facilities = [];

  for (const el of poiData.elements ?? []) {
    const tags = el.tags ?? {};
    const name = typeof tags.name === "string" ? tags.name.trim() : "";
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const regionCode = classifyRegion(lat, lon, tags);

    if (tags.place && ["village", "suburb", "town"].includes(tags.place)) {
      const key = `${regionCode}:${name.toLowerCase()}`;
      if (seenVillages.has(key)) continue;
      seenVillages.add(key);

      const popRaw = tags.population ? Number(String(tags.population).replace(/[^\d]/g, "")) : NaN;
      villages.push({
        id: villages.length + 1,
        region_code: regionCode,
        name,
        admin_code: tags["ref:bps"] ?? tags["wikidata"] ?? null,
        population_est: Number.isFinite(popRaw) && popRaw > 0 ? popRaw : null,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
      });
    } else if (tags.amenity === "hospital" || /puskesmas/i.test(name)) {
      // Deduplicate nearby entries with same normalized name (e.g. node + way for same building)
      const norm = name.toLowerCase().replace(/\s+/g, " ");
      const duplicate = facilities.some(
        (f) => f.name.toLowerCase() === norm || haversine(f.latitude, f.longitude, lat, lon) < 120
      );
      if (duplicate || seenFacilities.has(norm)) continue;
      seenFacilities.add(norm);

      const isPuskesmas = /puskesmas/i.test(name) || tags.amenity !== "hospital";
      facilities.push({
        region_code: regionCode,
        name,
        type: isPuskesmas ? "PUSKESMAS" : "HOSPITAL",
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
        is_active: true,
      });
    }
  }

  // Keep dataset tidy & deterministic
  villages.sort((a, b) => a.name.localeCompare(b.name, "id-ID"));
  villages.forEach((v, idx) => {
    v.id = idx + 1;
  });
  facilities.sort((a, b) => a.name.localeCompare(b.name, "id-ID"));

  const dataset = {
    study_area: {
      code: "bandung-raya",
      name: "Bandung Raya",
      boundary: null,
    },
    dataset_source: `OpenStreetMap via Overpass API (diambil ${new Date().toISOString().slice(0, 10)})`,
    dataset_license: "Open Database License (ODbL) — © OpenStreetMap contributors",
    regions: REGION_CENTERS.map((r) => ({ code: r.code, name: r.name, boundary: null })),
    roads,
    villages,
    facilities,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2));
  console.log(
    `Selesai! Disimpan ke ${outPath}\n` +
      `- Ruas jalan (terpecah di persimpangan): ${roads.length}\n` +
      `- Desa/kelurahan: ${villages.length}\n` +
      `- Fasilitas vital (RS & Puskesmas): ${facilities.length}`
  );
}

main().catch((err) => {
  console.error("Gagal mengambil data OSM:", err.message ?? err);
  process.exit(1);
});
