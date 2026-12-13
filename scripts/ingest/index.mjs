#!/usr/bin/env node
/**
 * LokaAkses — Region-agnostic dataset ingestion pipeline (TRD §6).
 *
 * Reads a licensed JSON dataset file containing study_area metadata, administrative regions,
 * road LineStrings, villages, and vital facilities; builds a cross-region connected road graph,
 * computes geodesic edge lengths, snaps villages/facilities within 2 km, validates connectivity,
 * and writes to Supabase PostgreSQL (or prints a dry-run report with --dry-run).
 *
 * Usage:
 *   node scripts/ingest/index.mjs --input path/to/dataset.json --dry-run
 *   node scripts/ingest/index.mjs --input path/to/dataset.json
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const SNAP_MAX_M = 2000;
const ALLOWED_HIGHWAYS = new Set([
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
]);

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

function normalizeHighway(raw) {
  if (typeof raw !== "string") return null;
  const base = raw.trim().toLowerCase().replace(/_link$/, "");
  return ALLOWED_HIGHWAYS.has(base) ? base : null;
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

function lineLengthM(coords) {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversine(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
  }
  return total;
}

function coordKey(lon, lat) {
  // ~1.1m precision at equator; deduplicates shared boundary vertices across regions.
  return `${Number(lon).toFixed(5)},${Number(lat).toFixed(5)}`;
}

function countComponents(nodes, edges) {
  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    adj.get(e.source_node)?.push(e.target_node);
    adj.get(e.target_node)?.push(e.source_node);
  }
  const visited = new Set();
  let components = 0;
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    components++;
    const stack = [n.id];
    visited.add(n.id);
    while (stack.length) {
      const cur = stack.pop();
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          stack.push(nxt);
        }
      }
    }
  }
  return components;
}

function snapNearest(lat, lon, nodes) {
  let bestNode = null;
  let bestDist = Infinity;
  for (const n of nodes) {
    const d = haversine(lat, lon, n.latitude, n.longitude);
    if (d < bestDist) {
      bestDist = d;
      bestNode = n;
    }
  }
  if (!bestNode || bestDist > SNAP_MAX_M) return { nearest_node_id: null, snap_distance_m: null };
  return { nearest_node_id: bestNode.id, snap_distance_m: Math.round(bestDist * 10) / 10 };
}

function validateDataset(doc) {
  if (!doc || typeof doc !== "object") throw new Error("Dataset JSON tidak valid.");
  if (!doc.study_area?.code || !doc.study_area?.name) {
    throw new Error("study_area.code dan study_area.name wajib diisi.");
  }
  if (!doc.dataset_source?.trim() || !doc.dataset_license?.trim()) {
    throw new Error("dataset_source dan dataset_license wajib dideklarasikan (PRD BR-08).");
  }
  if (!Array.isArray(doc.regions) || doc.regions.length === 0) {
    throw new Error("Minimal satu region administratif wajib tersedia.");
  }
  if (!Array.isArray(doc.roads) || doc.roads.length === 0) {
    throw new Error("Daftar roads (ruas jalan) tidak boleh kosong.");
  }
}

export function buildGraphFromDataset(doc) {
  validateDataset(doc);
  const regionMap = new Map(doc.regions.map((r, idx) => [String(r.code), { ...r, tempId: idx + 1 }]));

  const nodeByKey = new Map();
  const nodes = [];
  const edges = [];
  let nextNodeId = 1;
  let nextEdgeId = 1;
  let skippedRoads = 0;

  for (const road of doc.roads) {
    if (road.access === "private" || road.access === "no") {
      skippedRoads++;
      continue;
    }
    const highway = normalizeHighway(road.highway_type);
    const coords = road.geometry?.type === "LineString" ? road.geometry.coordinates : null;
    const region = regionMap.get(String(road.region_code));
    if (!highway || !region || !Array.isArray(coords) || coords.length < 2) {
      skippedRoads++;
      continue;
    }

    const start = coords[0];
    const end = coords[coords.length - 1];
    const startKey = coordKey(start[0], start[1]);
    const endKey = coordKey(end[0], end[1]);
    if (startKey === endKey) {
      skippedRoads++;
      continue;
    }

    let sourceNode = nodeByKey.get(startKey);
    if (!sourceNode) {
      sourceNode = {
        id: nextNodeId++,
        region_code: String(road.region_code),
        latitude: Number(start[1]),
        longitude: Number(start[0]),
      };
      nodeByKey.set(startKey, sourceNode);
      nodes.push(sourceNode);
    }

    let targetNode = nodeByKey.get(endKey);
    if (!targetNode) {
      targetNode = {
        id: nextNodeId++,
        region_code: String(road.region_code),
        latitude: Number(end[1]),
        longitude: Number(end[0]),
      };
      nodeByKey.set(endKey, targetNode);
      nodes.push(targetNode);
    }

    const lengthM = Math.max(1, Math.round(lineLengthM(coords) * 10) / 10);
    edges.push({
      id: nextEdgeId++,
      region_code: String(road.region_code),
      source_node: sourceNode.id,
      target_node: targetNode.id,
      length_m: lengthM,
      highway_type: highway,
      name: road.name ?? null,
      geometry: { type: "LineString", coordinates: coords },
    });
  }

  const villages = (doc.villages ?? []).map((v, idx) => {
    const snap = snapNearest(Number(v.latitude), Number(v.longitude), nodes);
    return {
      id: Number.isSafeInteger(v.id) ? v.id : idx + 1,
      region_code: String(v.region_code),
      name: String(v.name).trim(),
      admin_code: v.admin_code ?? null,
      population_est: v.population_est === null || v.population_est === undefined ? null : Number(v.population_est),
      latitude: Number(v.latitude),
      longitude: Number(v.longitude),
      ...snap,
    };
  });

  const facilities = (doc.facilities ?? []).map((f) => {
    const snap = snapNearest(Number(f.latitude), Number(f.longitude), nodes);
    return {
      region_code: String(f.region_code),
      name: String(f.name).trim(),
      type: f.type,
      latitude: Number(f.latitude),
      longitude: Number(f.longitude),
      is_active: f.is_active !== false,
      ...snap,
    };
  });

  const components = countComponents(nodes, edges);
  const snappedVillages = villages.filter((v) => v.nearest_node_id !== null).length;
  const snappedFacilities = facilities.filter((f) => f.nearest_node_id !== null).length;

  return {
    study_area: doc.study_area,
    dataset_source: doc.dataset_source.trim(),
    dataset_license: doc.dataset_license.trim(),
    regions: doc.regions,
    nodes,
    edges,
    villages,
    facilities,
    report: {
      nodes: nodes.length,
      edges: edges.length,
      skipped_roads: skippedRoads,
      connected_components: components,
      villages_total: villages.length,
      villages_snapped: snappedVillages,
      villages_snapped_pct: villages.length ? Math.round((snappedVillages / villages.length) * 1000) / 10 : 0,
      facilities_total: facilities.length,
      facilities_snapped: snappedFacilities,
    },
  };
}

async function batchInsert(db, table, rows, chunkSize = 500) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await db.from(table).insert(chunk);
    if (error) throw new Error(`Gagal insert ke ${table} (baris ${i}-${i + chunk.length}): ${error.message}`);
  }
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), ".env.local"));
  const args = parseArgs(process.argv.slice(2));
  if (!args.input || typeof args.input !== "string") {
    console.error("Usage: node scripts/ingest/index.mjs --input <dataset.json> [--dry-run]");
    process.exit(1);
  }

  const raw = fs.readFileSync(path.resolve(process.cwd(), args.input), "utf8");
  const built = buildGraphFromDataset(JSON.parse(raw));

  console.log("=== Laporan Validasi Ingestion LokaAkses ===");
  console.log(JSON.stringify({ study_area: built.study_area.code, source: built.dataset_source, license: built.dataset_license, ...built.report }, null, 2));

  if (args["dry-run"]) {
    console.log("Mode --dry-run selesai. Tidak ada data yang ditulis ke Supabase.");
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia untuk menulis ke Supabase.");
    process.exit(1);
  }

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const existingArea = await db.from("study_areas").select("id,graph_version").eq("code", built.study_area.code).maybeSingle();
  if (existingArea.error) throw existingArea.error;

  let studyAreaId;
  if (existingArea.data) {
    const upd = await db
      .from("study_areas")
      .update({
        name: built.study_area.name,
        boundary: built.study_area.boundary ?? null,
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
        boundary: built.study_area.boundary ?? null,
        dataset_source: built.dataset_source,
        dataset_license: built.dataset_license,
        imported_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (ins.error) throw ins.error;
    studyAreaId = ins.data.id;
  }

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

  const regionIds = [...regionIdByCode.values()];
  // Replace graph members for these regions cleanly (will fail safely if active road_reports reference edges).
  for (const tbl of ["vital_facilities", "villages", "road_edges", "road_nodes"]) {
    const del = await db.from(tbl).delete().in("region_id", regionIds);
    if (del.error) throw new Error(`Gagal membersihkan tabel ${tbl}: ${del.error.message}`);
  }

  // Remove administrative regions from the same study area that are absent
  // from the incoming dataset. This keeps UI filters and cross-region graph
  // calculations aligned with the active coverage.
  const incomingCodes = built.regions.map((r) => String(r.code));
  const obsolete = await db
    .from("regions")
    .select("id,code")
    .eq("study_area_id", studyAreaId)
    .not("code", "in", `(${incomingCodes.map((code) => `"${code.replace(/"/g, '""')}"`).join(",")})`);
  if (obsolete.error) throw obsolete.error;
  const obsoleteIds = (obsolete.data ?? []).map((r) => r.id);
  if (obsoleteIds.length > 0) {
    const delObsolete = await db.from("regions").delete().in("id", obsoleteIds);
    if (delObsolete.error) throw new Error(`Gagal menghapus region di luar cakupan: ${delObsolete.error.message}`);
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

  console.log(`Ingestion selesai untuk study_area=${built.study_area.code} (id=${studyAreaId}).`);
}

const isDirectRun = path.resolve(process.argv[1] ?? "").endsWith(path.join("scripts", "ingest", "index.mjs"));
if (isDirectRun) {
  main().catch((err) => {
    console.error("Ingestion gagal:", err.message ?? err);
    process.exit(1);
  });
}
