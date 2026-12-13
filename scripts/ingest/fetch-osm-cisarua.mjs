#!/usr/bin/env node
/**
 * LokaAkses — Build & migrate 5-Kecamatan Cisarua Corridor dataset:
 *   1. Kecamatan Cisarua     (32.17.03 / id3217130) — BPS:  82.300 jiwa ( 8 desa)
 *   2. Kecamatan Parongpong  (32.17.02 / id3217110) — BPS: 116.680 jiwa ( 7 desa)
 *   3. Kecamatan Ngamprah    (32.17.06 / id3217100) — BPS: 183.294 jiwa (11 desa)
 *   4. Kecamatan Padalarang  (32.17.08 / id3217090) — BPS: 187.710 jiwa (10 desa)
 *   5. Kecamatan Lembang     (32.17.01 / id3217120) — BPS: 203.232 jiwa (16 desa)
 *
 * Fetches:
 * - Official HDX-BPS-2020 village polygons (52 desa) + Kemendagri kecamatan boundary polygons
 * - Full OpenStreetMap road network (trunk, primary, secondary, tertiary, unclassified, residential)
 *   across the 5-kecamatan corridor (including 650m boundary buffer so cross-district connectors stay intact),
 *   split at every topological intersection and pre-simplified with Douglas-Peucker (~12m)
 * - Real OpenStreetMap Hospitals & Puskesmas inside/serving the 5 kecamatan
 * - Calibrated per-desa population estimates anchored to official BPS Kabupaten Bandung Barat Dalam Angka totals
 *
 * Usage:
 *   node scripts/ingest/fetch-osm-cisarua.mjs --out data/cisarua-5kec-osm.json
 *   node scripts/ingest/fetch-osm-cisarua.mjs --out data/cisarua-5kec-osm.json --apply
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { buildGraphFromDataset } from "./index.mjs";

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

// Tight bounding box covering the 5 kecamatan + ~1.5 km road connector margin: South, West, North, East
const BBOX = "-6.910,107.425,-6.715,107.740";

const DISTRICTS = [
  { code: "32.17.03", hdxCode: "id3217130", name: "Kecamatan Cisarua", bpsPop: 82300 },
  { code: "32.17.02", hdxCode: "id3217110", name: "Kecamatan Parongpong", bpsPop: 116680 },
  { code: "32.17.06", hdxCode: "id3217100", name: "Kecamatan Ngamprah", bpsPop: 183294 },
  { code: "32.17.08", hdxCode: "id3217090", name: "Kecamatan Padalarang", bpsPop: 187710 },
  { code: "32.17.01", hdxCode: "id3217120", name: "Kecamatan Lembang", bpsPop: 203232 },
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

function haversine(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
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

function polygonAreaAndCentroid(geom) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let totalArea = 0;
  let cxSum = 0;
  let cySum = 0;
  for (const poly of polys) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let a = 0;
    let cx = 0;
    let cy = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const x0 = ring[j][0], y0 = ring[j][1];
      const x1 = ring[i][0], y1 = ring[i][1];
      const cross = x0 * y1 - x1 * y0;
      a += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
    a *= 0.5;
    const absA = Math.abs(a);
    if (absA > 1e-12) {
      totalArea += absA;
      cxSum += (cx / (6 * a)) * absA;
      cySum += (cy / (6 * a)) * absA;
    }
  }
  if (totalArea <= 0) {
    const ring = polys[0]?.[0] ?? [[107.55, -6.80]];
    return { area: 1e-6, lon: ring[0][0], lat: ring[0][1] };
  }
  return { area: totalArea, lon: cxSum / totalArea, lat: cySum / totalArea };
}

function minDistToGeometryM(lat, lon, geom) {
  if (pointInGeometry(lon, lat, geom)) return 0;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let best = Infinity;
  for (const poly of polys) {
    const ring = poly[0] ?? [];
    // Sample every vertex (district polygons are compact)
    for (let i = 0; i < ring.length; i++) {
      const d = haversine(lat, lon, ring[i][1], ring[i][0]);
      if (d < best) best = d;
    }
  }
  return best;
}

function sqSegmentDist(p, a, b) {
  let x = a[0], y = a[1];
  let dx = b[0] - x, dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) { x = b[0]; y = b[1]; }
    else if (t > 0) { x += dx * t; y += dy * t; }
  }
  dx = p[0] - x; dy = p[1] - y;
  return dx * dx + dy * dy;
}

function roundCoord(c) {
  return [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5];
}

function simplifyCoords(coords, tolerance = 0.00011) {
  const len = coords.length;
  if (len <= 2) return coords.map(roundCoord);
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(len);
  keep[0] = 1;
  keep[len - 1] = 1;
  const stack = [[0, len - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    let maxDist = 0, idx = -1;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegmentDist(coords[i], coords[first], coords[last]);
      if (d > maxDist) { maxDist = d; idx = i; }
    }
    if (maxDist > sqTol && idx !== -1) {
      keep[idx] = 1;
      if (idx - first > 1) stack.push([first, idx]);
      if (last - idx > 1) stack.push([idx, last]);
    }
  }
  const out = [];
  for (let i = 0; i < len; i++) if (keep[i]) out.push(roundCoord(coords[i]));
  return out.length >= 2 ? out : [roundCoord(coords[0]), roundCoord(coords[len - 1])];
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
          "User-Agent": "LokaAkses-CisaruaIngest/1.0 (https://openstreetmap.org/copyright)",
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

function normalizeName(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/^(desa|kelurahan|kel\.?|ds\.?)\s+/i, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

async function batchInsert(db, table, rows, chunkSize = 500) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await db.from(table).insert(chunk);
    if (error) throw new Error(`Gagal insert ke ${table} (baris ${i}): ${error.message}`);
  }
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), ".env.local"));
  const args = parseArgs(process.argv.slice(2));
  const outPath = path.resolve(
    process.cwd(),
    typeof args.out === "string" ? args.out : "data/cisarua-5kec-osm.json"
  );

  console.log("[1/4] Mengambil poligon batas resmi 5 kecamatan & 52 desa di sekitar Cisarua...");
  const [kbbVil, kbbDist] = await Promise.all([
    fetch(
      "https://raw.githubusercontent.com/BagasAbi/jawa-barat-geojson-kelurahan/main/id3217_bandung_barat/id3217_bandung_barat.geojson"
    ).then((r) => {
      if (!r.ok) throw new Error(`Gagal unduh desa KBB: HTTP ${r.status}`);
      return r.json();
    }),
    fetch(
      "https://raw.githubusercontent.com/aaronsanger/idn-geojson/main/districts/32_17.geojson"
    ).then((r) => {
      if (!r.ok) throw new Error(`Gagal unduh batas kecamatan KBB: HTTP ${r.status}`);
      return r.json();
    }),
  ]);

  const distGeomByCode = new Map(kbbDist.features.map((f) => [String(f.properties.code), f.geometry]));
  const regions = DISTRICTS.map((d) => {
    const geom = distGeomByCode.get(d.code);
    if (!geom) throw new Error(`Poligon kecamatan ${d.name} (${d.code}) tidak ditemukan.`);
    return {
      code: d.code,
      name: d.name,
      boundary: geom,
      bpsPop: d.bpsPop,
      hdxCode: d.hdxCode,
    };
  });

  function classifyPointToDistrict(lat, lon, maxBufferM = 650) {
    for (const reg of regions) {
      if (pointInGeometry(lon, lat, reg.boundary)) return reg.code;
    }
    let bestCode = null;
    let bestDist = Infinity;
    for (const reg of regions) {
      const d = minDistToGeometryM(lat, lon, reg.boundary);
      if (d < bestDist) {
        bestDist = d;
        bestCode = reg.code;
      }
    }
    return bestDist <= maxBufferM ? bestCode : null;
  }

  // 2. Fetch OSM road network across the 5 kecamatan (including residential & unclassified rural village access roads!)
  console.log("[2/4] Mengambil jaringan jalan OSM (trunk s/d residential) untuk 5 kecamatan...");
  const roadsQl = `
    [out:json][timeout:75];
    (
      way["highway"~"^(trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$"]["access"!~"^(private|no)$"](${BBOX});
    );
    (._;>;);
    out body;
  `;
  const roadData = await queryOverpass(roadsQl, "jaringan jalan 5 kecamatan sekitar Cisarua");

  const osmNodes = new Map();
  const osmWays = [];
  for (const el of roadData.elements ?? []) {
    if (el.type === "node" && Number.isFinite(el.lat) && Number.isFinite(el.lon)) {
      osmNodes.set(el.id, { lat: el.lat, lon: el.lon });
    } else if (el.type === "way" && Array.isArray(el.nodes) && el.nodes.length >= 2) {
      osmWays.push(el);
    }
  }

  const nodeUsage = new Map();
  for (const way of osmWays) {
    for (let i = 0; i < way.nodes.length; i++) {
      const nid = way.nodes[i];
      nodeUsage.set(nid, (nodeUsage.get(nid) ?? 0) + 1);
    }
  }

  const rawRoads = [];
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
        // Keep arterial connectors up to 800m buffer around boundary so border villages stay connected,
        // and local residential roads strictly inside or within 150m of the 5 kecamatan polygons
        const buf =
          highway === "residential" ? 120 : highway === "unclassified" ? 350 : 800;
        const regCode = classifyPointToDistrict(mid[1], mid[0], buf);
        if (regCode) {
          rawRoads.push({
            region_code: regCode,
            name: wayName,
            highway_type: highway,
            geometry: { type: "LineString", coordinates: simplifyCoords(coords) },
          });
        }
      }
      segStart = i;
    }
  }

  // Keep only the main connected road graph + any component >= 6 edges so tiny isolated park paths don't clutter
  const adjKey = new Map();
  const keyOf = (c) => `${c[0].toFixed(5)},${c[1].toFixed(5)}`;
  rawRoads.forEach((rd, idx) => {
    const a = keyOf(rd.geometry.coordinates[0]);
    const b = keyOf(rd.geometry.coordinates[rd.geometry.coordinates.length - 1]);
    if (!adjKey.has(a)) adjKey.set(a, []);
    if (!adjKey.has(b)) adjKey.set(b, []);
    adjKey.get(a).push({ to: b, idx });
    adjKey.get(b).push({ to: a, idx });
  });
  const visitedNodes = new Set();
  const keepRoadIdx = new Set();
  for (const startKey of adjKey.keys()) {
    if (visitedNodes.has(startKey)) continue;
    const stack = [startKey];
    visitedNodes.add(startKey);
    const compEdges = new Set();
    while (stack.length) {
      const u = stack.pop();
      for (const { to, idx } of adjKey.get(u) ?? []) {
        compEdges.add(idx);
        if (!visitedNodes.has(to)) {
          visitedNodes.add(to);
          stack.push(to);
        }
      }
    }
    if (compEdges.size >= 8) {
      for (const idx of compEdges) keepRoadIdx.add(idx);
    }
  }
  const roads = rawRoads.filter((_, idx) => keepRoadIdx.has(idx));

  // 3. Fetch OSM village place nodes (for exact OSM center / population tags if present) & vital facilities
  console.log("[3/4] Mengambil titik desa & fasilitas kesehatan (RSUD/RS & Puskesmas) OSM...");
  const poiQl = `
    [out:json][timeout:60];
    (
      node["place"~"^(village|suburb|town|hamlet)$"]["name"](${BBOX});
      nwr["amenity"="hospital"]["name"](${BBOX});
      nwr["amenity"~"^(clinic|doctors|hospital)$"]["name"~"Puskesmas",i](${BBOX});
    );
    out center;
  `;
  const poiData = await queryOverpass(poiQl, "titik desa & fasilitas kesehatan");

  const osmVillagePlaces = [];
  const seenFacilities = new Set();
  const facilities = [];

  for (const el of poiData.elements ?? []) {
    const tags = el.tags ?? {};
    const name = typeof tags.name === "string" ? tags.name.trim() : "";
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    if (tags.place) {
      const popRaw = tags.population ? Number(String(tags.population).replace(/[^\d]/g, "")) : NaN;
      osmVillagePlaces.push({
        name,
        norm: normalizeName(name),
        lat,
        lon,
        pop: Number.isFinite(popRaw) && popRaw > 0 ? popRaw : null,
      });
      continue;
    }

    if (tags.amenity === "hospital" || /puskesmas/i.test(name)) {
      // Only include facilities inside or within 400m of the 5 kecamatan
      const regCode = classifyPointToDistrict(lat, lon, 400);
      if (!regCode) continue;

      const norm = name.toLowerCase().replace(/\s+/g, " ");
      const duplicate = facilities.some(
        (f) => f.name.toLowerCase() === norm || haversine(f.latitude, f.longitude, lat, lon) < 120
      );
      if (duplicate || seenFacilities.has(norm)) continue;
      seenFacilities.add(norm);

      const isPuskesmas = /puskesmas/i.test(name) || tags.amenity !== "hospital";
      facilities.push({
        region_code: regCode,
        name,
        type: isPuskesmas ? "PUSKESMAS" : "HOSPITAL",
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lon.toFixed(6)),
        is_active: true,
      });
    }
  }

  // Ensure Posko BPBD Cisarua is present as an active POSKO vital facility if no POSKO exists
  if (!facilities.some((f) => f.type === "POSKO")) {
    facilities.push({
      region_code: "32.17.03",
      name: "Posko Siaga Kecamatan Cisarua",
      type: "POSKO",
      latitude: -6.8161,
      longitude: 107.5538,
      is_active: true,
    });
  }

  // 4. Build authoritative 52 villages list from HDX-BPS-2020 polygons for the 5 kecamatan,
  // snapping coordinates to the OSM settlement node when inside the village polygon (so markers sit on the village center rather than forest slopes)
  const districtByHdx = new Map(DISTRICTS.map((d) => [d.hdxCode, d]));
  const rawVillagesByDistrict = new Map(DISTRICTS.map((d) => [d.code, []]));

  for (const feat of kbbVil.features) {
    const props = feat.properties ?? {};
    const dist = districtByHdx.get(props.district_code);
    if (!dist) continue;

    const polyStats = polygonAreaAndCentroid(feat.geometry);
    const vName = String(props.village ?? "").trim();
    const vNorm = normalizeName(vName);

    // Prefer exact OSM village place node inside this village polygon so marker lands on the inhabited road settlement
    const matchingPlace = osmVillagePlaces.find(
      (p) => p.norm === vNorm && pointInGeometry(p.lon, p.lat, feat.geometry)
    );
    const lat = matchingPlace ? matchingPlace.lat : polyStats.lat;
    const lon = matchingPlace ? matchingPlace.lon : polyStats.lon;

    rawVillagesByDistrict.get(dist.code).push({
      region_code: dist.code,
      name: vName,
      admin_code: props.village_code ?? null,
      exact_pop: matchingPlace?.pop ?? null,
      weight: Math.pow(polyStats.area, 0.35), // gentle area weighting so compact populous villages & wider highland villages stay balanced
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lon.toFixed(6)),
    });
  }

  const villages = [];
  for (const dist of DISTRICTS) {
    const list = rawVillagesByDistrict.get(dist.code) ?? [];
    const knownSum = list.reduce((s, v) => s + (v.exact_pop ?? 0), 0);
    const missing = list.filter((v) => v.exact_pop === null);
    const remaining = Math.max(missing.length * 1500, dist.bpsPop - knownSum);
    const weightSum = missing.reduce((s, v) => s + v.weight, 0) || 1;

    for (const v of list) {
      const pop =
        v.exact_pop !== null
          ? v.exact_pop
          : Math.round((remaining * (v.weight / weightSum)) / 10) * 10;
      villages.push({
        id: 0,
        region_code: v.region_code,
        name: v.name,
        admin_code: v.admin_code,
        population_est: pop,
        latitude: v.latitude,
        longitude: v.longitude,
      });
    }
  }

  villages.sort((a, b) => a.name.localeCompare(b.name, "id-ID"));
  villages.forEach((v, idx) => {
    v.id = idx + 1;
  });
  facilities.sort((a, b) => a.name.localeCompare(b.name, "id-ID"));

  const dataset = {
    study_area: {
      code: "bandung-raya",
      name: "Kawasan Cisarua & Sekitarnya (5 Kecamatan)",
      boundary: null,
    },
    dataset_source: `OpenStreetMap (Overpass) + Poligon Desa HDX-BPS 2020 & BPS Kab. Bandung Barat (${new Date().toISOString().slice(0, 10)})`,
    dataset_license: "ODbL (© OpenStreetMap contributors) · CC-BY-IGO (HDX/BPS)",
    regions: regions.map((r) => ({ code: r.code, name: r.name, boundary: r.boundary })),
    roads,
    villages,
    facilities,
  };

  const built = buildGraphFromDataset(dataset);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2));

  console.log("=== Ringkasan Dataset 5 Kecamatan Sekitar Cisarua ===");
  console.log(JSON.stringify(built.report, null, 2));
  for (const r of regions) {
    const rv = built.villages.filter((v) => v.region_code === r.code);
    const rf = built.facilities.filter((f) => f.region_code === r.code);
    const re = built.edges.filter((e) => e.region_code === r.code);
    console.log(
      `  • ${r.name} (${r.code}): ${rv.length} desa (${rv.filter((x) => x.nearest_node_id !== null).length} tersambung), ${rf.length} fasilitas, ${re.length} segmen ruas`
    );
  }

  if (!args.apply) {
    console.log(`Disimpan ke ${outPath}. Tambahkan --apply untuk memigrasikan Supabase.`);
    return;
  }

  console.log("[4/4] Memigrasikan database Supabase ke cakupan 5 kecamatan sekitar Cisarua...");
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia di .env.local.");
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const existingArea = await db
    .from("study_areas")
    .select("id,graph_version")
    .eq("code", built.study_area.code)
    .maybeSingle();
  if (existingArea.error) throw existingArea.error;

  let studyAreaId;
  if (existingArea.data) {
    const upd = await db
      .from("study_areas")
      .update({
        name: built.study_area.name,
        graph_version: existingArea.data.graph_version + 1,
        dataset_source: built.dataset_source,
        dataset_license: built.dataset_license,
        imported_at: new Date().toISOString(),
      })
      .eq("id", existingArea.data.id)
      .select("id")
      .single();
    if (upd.error) throw upd.error;
    studyAreaId = upd.data.id;
  } else {
    const ins = await db
      .from("study_areas")
      .insert({
        code: built.study_area.code,
        name: built.study_area.name,
        dataset_source: built.dataset_source,
        dataset_license: built.dataset_license,
        imported_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (ins.error) throw ins.error;
    studyAreaId = ins.data.id;
  }

  // Remove old Bandung-wide reports, graph nodes/edges, villages, facilities, and legacy 3-city/regency regions
  const oldRegs = await db.from("regions").select("id,code").eq("study_area_id", studyAreaId);
  if (oldRegs.error) throw oldRegs.error;
  const oldRegIds = (oldRegs.data ?? []).map((r) => r.id);

  if (oldRegIds.length > 0) {
    // Clear legacy reports tied to old Bandung-wide edges/regions so foreign keys allow clean region migration
    const delReports = await db.from("road_reports").delete().in("region_id", oldRegIds);
    if (delReports.error) throw new Error(`Gagal membersihkan road_reports lama: ${delReports.error.message}`);

    for (const tbl of ["vital_facilities", "villages", "road_edges", "road_nodes"]) {
      const del = await db.from(tbl).delete().in("region_id", oldRegIds);
      if (del.error) throw new Error(`Gagal membersihkan ${tbl}: ${del.error.message}`);
    }

    // Supabase/PostgREST may return a successful delete while an older import
    // still contains rows under a legacy region id. Verify the replacement
    // boundary is empty before inserting IDs that start at 1 again.
    for (const tbl of ["road_nodes", "road_edges", "villages", "vital_facilities"]) {
      const remaining = await db.from(tbl).select("id", { count: "exact", head: true }).in("region_id", oldRegIds);
      if (remaining.error) throw new Error(`Gagal memeriksa ${tbl} lama: ${remaining.error.message}`);
      if ((remaining.count ?? 0) > 0) {
        throw new Error(`Data lama masih tersisa di ${tbl} (${remaining.count} baris). Hentikan ingestion agar tidak terjadi konflik ID.`);
      }
    }
  }

  // Upsert the 5 kecamatan regions
  const regionIdByCode = new Map();
  for (const reg of built.regions) {
    const res = await db
      .from("regions")
      .upsert(
        {
          study_area_id: studyAreaId,
          code: String(reg.code),
          name: reg.name,
          boundary: reg.boundary ?? null,
        },
        { onConflict: "code" }
      )
      .select("id,code")
      .single();
    if (res.error) throw res.error;
    regionIdByCode.set(res.data.code, res.data.id);
  }

  // Delete obsolete regions (e.g. old 3273, 3204, 3217) that are not in the 5 kecamatan
  const newCodes = new Set(built.regions.map((r) => String(r.code)));
  const obsoleteRegIds = (oldRegs.data ?? [])
    .filter((r) => !newCodes.has(String(r.code)))
    .map((r) => r.id);
  if (obsoleteRegIds.length > 0) {
    const delObsolete = await db.from("regions").delete().in("id", obsoleteRegIds);
    if (delObsolete.error) {
      throw new Error(`Gagal menghapus region lama (3273/3204/3217): ${delObsolete.error.message}`);
    }
  }

  await batchInsert(
    db,
    "road_nodes",
    built.nodes.map((n) => ({
      id: n.id,
      region_id: regionIdByCode.get(n.region_code),
      latitude: n.latitude,
      longitude: n.longitude,
    }))
  );

  await batchInsert(
    db,
    "road_edges",
    built.edges.map((e) => ({
      id: e.id,
      region_id: regionIdByCode.get(e.region_code),
      source_node: e.source_node,
      target_node: e.target_node,
      length_m: e.length_m,
      highway_type: e.highway_type,
      name: e.name,
      geometry: e.geometry,
    }))
  );

  await batchInsert(
    db,
    "villages",
    built.villages.map((v) => ({
      id: v.id,
      region_id: regionIdByCode.get(v.region_code),
      name: v.name,
      admin_code: v.admin_code,
      population_est: v.population_est,
      nearest_node_id: v.nearest_node_id,
      snap_distance_m: v.snap_distance_m,
      latitude: v.latitude,
      longitude: v.longitude,
    }))
  );

  await batchInsert(
    db,
    "vital_facilities",
    built.facilities.map((f) => ({
      region_id: regionIdByCode.get(f.region_code),
      name: f.name,
      type: f.type,
      nearest_node_id: f.nearest_node_id,
      snap_distance_m: f.snap_distance_m,
      latitude: f.latitude,
      longitude: f.longitude,
      is_active: f.is_active,
    }))
  );

  // Also clear stale cached inspection tasks tied to old Bandung-wide edge IDs
  for (const f of [".inspections-cache.json", ".observations-cache.json"]) {
    const fp = path.resolve(process.cwd(), f);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  await db.storage.from("magma-private").remove(["field-inspections-v1.json", "field-observations-v1.json"]).catch(() => {});

  console.log(
    `[Supabase] Migrasi 5 kecamatan sekitar Cisarua selesai! (${built.villages.length} desa, ${built.facilities.length} fasilitas vital, ${built.edges.length} segmen ruas jalan)`
  );
}

main().catch((err) => {
  console.error("Gagal membangun dataset Cisarua 5 kecamatan:", err.message ?? err);
  process.exit(1);
});
