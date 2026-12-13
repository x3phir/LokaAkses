import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { analyze, blockedEdges, priorities, route, vulnerability } from "../lib/graph";
import { freshness, type GraphData } from "../lib/domain";
import { facilitySchema, reportSchema, reviewSchema } from "../lib/validation";
import { buildCsv, sanitizeCsvCell } from "../lib/csv";
import { simplifyCoords } from "../lib/simplify";
// @ts-expect-error ESM script helper
import { buildGraphFromDataset } from "../scripts/ingest/index.mjs";

const results: string[] = [];
function test(name: string, fn: () => void) {
  fn();
  results.push(`PASS: ${name}`);
}

const now = Date.now();
const freshIso = new Date(now - 5 * 60_000).toISOString();
const staleIso = new Date(now - 45 * 60_000).toISOString();
const expiredIso = new Date(now - 7 * 3_600_000).toISOString();
const futureIso = new Date(now + 2 * 3_600_000).toISOString();

const fixture: GraphData = {
  regions: [{ id: 1, name: "Kabupaten Bandung", code: "3204", boundary: null }],
  nodes: [
    { id: 1, latitude: -6.9, longitude: 107.6 },
    { id: 2, latitude: -6.91, longitude: 107.6 },
    { id: 3, latitude: -6.9, longitude: 107.61 },
    { id: 4, latitude: -6.91, longitude: 107.61 },
  ],
  edges: [
    { id: 10, region_id: 1, source_node: 1, target_node: 2, length_m: 1000, name: "Jl. Utara", highway_type: "primary", geometry: { type: "LineString", coordinates: [[107.6, -6.9], [107.6, -6.91]] } },
    { id: 11, region_id: 1, source_node: 1, target_node: 3, length_m: 1000, name: "Jl. Timur", highway_type: "primary", geometry: { type: "LineString", coordinates: [[107.6, -6.9], [107.61, -6.9]] } },
    { id: 12, region_id: 1, source_node: 1, target_node: 4, length_m: 1500, name: "Jl. Selatan A", highway_type: "secondary", geometry: { type: "LineString", coordinates: [[107.6, -6.9], [107.61, -6.91]] } },
    { id: 13, region_id: 1, source_node: 4, target_node: 3, length_m: 1500, name: "Jl. Selatan B", highway_type: "secondary", geometry: { type: "LineString", coordinates: [[107.61, -6.91], [107.61, -6.9]] } },
  ],
  villages: [
    { id: 101, region_id: 1, name: "Desa A", population_est: 5000, nearest_node_id: 2, latitude: -6.91, longitude: 107.6 },
    { id: 102, region_id: 1, name: "Desa B", population_est: 3000, nearest_node_id: 3, latitude: -6.9, longitude: 107.61 },
    { id: 103, region_id: 1, name: "Desa C", population_est: 1000, nearest_node_id: null, latitude: -6.95, longitude: 107.65 },
  ],
  facilities: [
    { id: 1, region_id: 1, name: "RSUD Utama", type: "HOSPITAL", is_active: true, nearest_node_id: 1, snap_distance_m: 10, latitude: -6.9, longitude: 107.6 },
  ],
  confirmed_edges: [10],
  hazard_edges: [11],
  hazards: [],
  snapshots: [
    { id: 1, endpoint_key: "volcano_status", payload_json: {}, source_updated_at: freshIso, fetched_at: freshIso, expires_at: futureIso },
  ],
  loaded_at: freshIso,
};

test("freshness thresholds (30 min stale, 6 h expired)", () => {
  assert.deepEqual(freshness({ fetched_at: freshIso, expires_at: futureIso }, now), { stale: false, expired: false });
  assert.deepEqual(freshness({ fetched_at: staleIso, expires_at: futureIso }, now), { stale: true, expired: false });
  assert.deepEqual(freshness({ fetched_at: expiredIso, expires_at: futureIso }, now), { stale: true, expired: true });
});

test("Dijkstra classification in confirmed vs estimated modes", () => {
  const confirmed = analyze(fixture, "confirmed");
  assert.equal(confirmed.available, true);
  assert.deepEqual(confirmed.summary, { NORMAL: 1, DETOUR: 0, ISOLATED: 1, UNKNOWN: 1 });
  assert.equal(confirmed.villages.find((v) => v.id === 101)?.status, "ISOLATED");
  assert.equal(confirmed.villages.find((v) => v.id === 102)?.status, "NORMAL");
  assert.equal(confirmed.villages.find((v) => v.id === 103)?.status, "UNKNOWN");

  const estimated = analyze(fixture, "estimated");
  assert.deepEqual(estimated.summary, { NORMAL: 0, DETOUR: 1, ISOLATED: 1, UNKNOWN: 1 });
  const detourVillage = estimated.villages.find((v) => v.id === 102)!;
  assert.equal(detourVillage.baseline_m, 1000);
  assert.equal(detourVillage.current_m, 3000);
  assert.equal(detourVillage.detour_m, 2000);
});

test("no usable facility disables calculation cleanly", () => {
  const noFac = analyze({ ...fixture, facilities: [] }, "confirmed");
  assert.equal(noFac.available, false);
  assert.equal(noFac.villages.length, 0);
});

test("expired snapshot excludes hazard edges in estimated mode", () => {
  const expiredFixture: GraphData = {
    ...fixture,
    snapshots: [{ id: 1, endpoint_key: "volcano_status", payload_json: {}, source_updated_at: expiredIso, fetched_at: expiredIso, expires_at: futureIso }],
  };
  const blocked = blockedEdges(expiredFixture, "estimated", now);
  assert.deepEqual(blocked.hazard, []);
  assert.equal(blocked.blocked.has(11), false);
});

test("vulnerability detects single-point-of-failure villages", () => {
  const vuln = vulnerability(fixture);
  assert.equal(vuln.available, true);
  assert.equal(vuln.villages.length, 1);
  assert.equal(vuln.villages[0].id, 101);
  assert.deepEqual(vuln.villages[0].critical_edges, [10]);
});

test("greedy priorities & joint opening detection", () => {
  const prio = priorities(fixture, "confirmed");
  assert.equal(prio.available, true);
  assert.equal(prio.rows.length, 1);
  assert.equal(prio.rows[0].edge_id, 10);
  assert.equal(prio.rows[0].population, 5000);
  assert.equal(prio.needs_joint_opening, false);

  // Two sequential edges blocking the only path to node 4 -> opening either alone gives 0, opening both restores
  const serialGraph: GraphData = {
    ...fixture,
    edges: [
      { id: 20, region_id: 1, source_node: 1, target_node: 2, length_m: 1000, name: "Segmen 1", highway_type: "primary", geometry: { type: "LineString", coordinates: [[107.6, -6.9], [107.6, -6.91]] } },
      { id: 21, region_id: 1, source_node: 2, target_node: 4, length_m: 1000, name: "Segmen 2", highway_type: "primary", geometry: { type: "LineString", coordinates: [[107.6, -6.91], [107.61, -6.91]] } },
    ],
    villages: [{ id: 201, region_id: 1, name: "Desa Ujung", population_est: 2500, nearest_node_id: 4, latitude: -6.91, longitude: 107.61 }],
    confirmed_edges: [20, 21],
    hazard_edges: [],
  };
  const jointPrio = priorities(serialGraph, "confirmed");
  assert.equal(jointPrio.rows.length, 0);
  assert.equal(jointPrio.needs_joint_opening, true);
});

test("logistics route detours around blocked edges", () => {
  const routed = route(fixture, "estimated", { latitude: -6.9, longitude: 107.6 }, { latitude: -6.9, longitude: 107.61 });
  assert.equal("error" in routed, false);
  if (!("error" in routed)) {
    assert.equal(routed.distance_m, 3000);
    assert.equal(routed.blocked_on_baseline, true);
    assert.deepEqual(routed.edge_ids, [12, 13]);
  }
});

test("Zod schemas enforce report, review, and facility rules", () => {
  assert.equal(
    reportSchema.safeParse({
      client_uuid: "00000000-0000-4000-8000-000000000001",
      region_id: 1,
      report_type: "ROAD_BLOCKED",
      description: "Longsor menutup badan jalan utama sepanjang 20 meter.",
      captured_at: freshIso,
      latitude: -6.91,
      longitude: 107.61,
    }).success,
    true
  );
  assert.equal(
    reportSchema.safeParse({
      client_uuid: "00000000-0000-4000-8000-000000000001",
      region_id: 1,
      report_type: "ROAD_BLOCKED",
      description: "Longsor menutup badan jalan utama sepanjang 20 meter.",
      captured_at: futureIso,
      latitude: -6.91,
      longitude: 107.61,
    }).success,
    false
  );
  assert.equal(reviewSchema.safeParse({ action: "REJECTED", edge_id: null, note: "" }).success, false);
  assert.equal(reviewSchema.safeParse({ action: "VERIFIED", edge_id: null, note: "" }).success, false);
  assert.equal(reviewSchema.safeParse({ action: "VERIFIED", edge_id: 10, note: "" }).success, true);
  assert.equal(
    facilitySchema.safeParse({ name: "RSUD Uji", region_id: 1, type: "HOSPITAL", is_active: true, latitude: -6.9, longitude: 107.6 }).success,
    true
  );
});

test("CSV export neutralizes formula injection and writes metadata lines", () => {
  assert.equal(sanitizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeCsvCell("+1+1"), "'+1+1");
  assert.equal(sanitizeCsvCell("-2+3"), "'-2+3");
  assert.equal(sanitizeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('Desa "A", Barat'), '"Desa ""A"", Barat"');
  const csv = buildCsv(["LokaAkses Test"], ["name", "formula"], [["Desa Aman", "=1+1"]]);
  assert.ok(csv.startsWith("# LokaAkses Test\r\nname,formula\r\nDesa Aman,'=1+1\r\n"));
});

test("ingest pipeline builds cross-region connected graph and requires license", () => {
  const examplePath = path.resolve(process.cwd(), "scripts/ingest/schema.example.json");
  const doc = JSON.parse(fs.readFileSync(examplePath, "utf8"));
  const built = buildGraphFromDataset(doc);
  assert.equal(built.report.nodes, 3);
  assert.equal(built.report.edges, 2);
  assert.equal(built.report.connected_components, 1);
  assert.equal(built.report.villages_snapped, 1);
  assert.equal(built.report.facilities_snapped, 1);

  assert.throws(() => buildGraphFromDataset({ ...doc, dataset_license: "" }), /dataset_license/);
});

test("Douglas-Peucker simplification reduces collinear points while preserving endpoints", () => {
  const line = [
    [107.600001, -6.900001],
    [107.601001, -6.900001],
    [107.602001, -6.900001],
    [107.603001, -6.900001],
    [107.604001, -6.902001],
    [107.605001, -6.902001],
  ];
  const simplified = simplifyCoords(line, 0.00013);
  assert.ok(simplified.length < line.length);
  assert.deepEqual(simplified[0], [107.6, -6.9]);
  assert.deepEqual(simplified[simplified.length - 1], [107.605, -6.902]);
});

console.log(results.join("\n"));
console.log(`\nTotal: ${results.length} tests passed.`);
