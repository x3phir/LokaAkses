#!/usr/bin/env node
/**
 * LokaAkses — Pre-simplify `road_edges.geometry` in Supabase PostgreSQL using Douglas-Peucker
 * (tolerance ~14m, 5-decimal rounding) while preserving exact `length_m`, `source_node`, `target_node`,
 * and endpoint coordinates so Dijkstra distances & topology remain 100% identical.
 *
 * Usage:
 *   node scripts/ingest/simplify-edges.mjs
 */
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

function simplifyCoords(coords, tolerance = 0.00013) {
  const len = coords.length;
  if (len <= 2) return coords.map(roundCoord);
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(len);
  keep[0] = 1; keep[len - 1] = 1;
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

async function main() {
  loadDotEnv(path.resolve(process.cwd(), ".env.local"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi.");

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // Fetch all road_edges in pages of 1000
  const all = [];
  for (let from = 0; ; from += 1000) {
    const res = await db
      .from("road_edges")
      .select("id,region_id,source_node,target_node,length_m,highway_type,name,geometry")
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (res.error) throw res.error;
    if (!res.data.length) break;
    all.push(...res.data);
    if (res.data.length < 1000) break;
  }

  let beforePoints = 0;
  let afterPoints = 0;
  const changed = [];

  for (const edge of all) {
    const coords = edge.geometry?.coordinates ?? [];
    beforePoints += coords.length;
    const simp = simplifyCoords(coords);
    afterPoints += simp.length;
    if (simp.length !== coords.length || JSON.stringify(simp) !== JSON.stringify(coords)) {
      changed.push({
        id: edge.id,
        region_id: edge.region_id,
        source_node: edge.source_node,
        target_node: edge.target_node,
        length_m: edge.length_m,
        highway_type: edge.highway_type,
        name: edge.name,
        geometry: { type: "LineString", coordinates: simp },
      });
    }
  }

  console.log(
    `[Simplify] ${all.length} ruas dianalisis: ${beforePoints.toLocaleString("id-ID")} → ${afterPoints.toLocaleString("id-ID")} titik koordinat (-${Math.round(((beforePoints - afterPoints) / beforePoints) * 100)}%). Memperbarui ${changed.length} ruas di Supabase...`
  );

  for (let i = 0; i < changed.length; i += 250) {
    const chunk = changed.slice(i, i + 250);
    const up = await db.from("road_edges").upsert(chunk, { onConflict: "id" });
    if (up.error) throw new Error(`Gagal upsert batch ${i}: ${up.error.message}`);
  }

  console.log("[Simplify] Selesai memperbarui geometri ruas di Supabase.");
}

main().catch((err) => {
  console.error("Simplify gagal:", err.message ?? err);
  process.exit(1);
});
