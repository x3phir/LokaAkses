import "server-only";
import crypto from "node:crypto";
import { serverClient, isConfigured } from "./supabase/server";
import { currentProfile } from "./auth";
import { ApiError, checkDb } from "./api";
import type { GraphData } from "./domain";
import { freshness } from "./domain";
import { vulnerability } from "./graph";
import { estimateLandslideRoadImpacts } from "./landslide-impact";
import { maybeTriggerBackgroundMagmaSync } from "./magma-sync";
import { simplifyLineString } from "./simplify";

type CacheScope = "public" | "coordinator";
type CachedEntry = {
  data: GraphData;
  etag: string;
  expiresAt: number;
};

const CACHE_TTL_MS = 60_000;
const graphCache: Record<CacheScope, CachedEntry | null> = {
  public: null,
  coordinator: null,
};
const inflight: Record<CacheScope, Promise<CachedEntry> | null> = {
  public: null,
  coordinator: null,
};
let cachedVulnerability: { etag: string; result: ReturnType<typeof vulnerability> } | null = null;

function compactGraph(raw: GraphData): GraphData {
  return {
    ...raw,
    edges: raw.edges.map((e) => ({
      ...e,
      length_m: Math.round(e.length_m * 10) / 10,
      geometry: simplifyLineString(e.geometry),
    })),
  };
}

function pointInRing(lon: number, lat: number, ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeo(lon: number, lat: number, geom: GeoJSON.Geometry): boolean {
  if (geom.type === "Polygon") {
    return geom.coordinates.length > 0 && pointInRing(lon, lat, geom.coordinates[0]);
  }
  if (geom.type === "MultiPolygon") {
    return geom.coordinates.some((poly) => poly.length > 0 && pointInRing(lon, lat, poly[0]));
  }
  return false;
}

function computeEtag(data: GraphData, scope: CacheScope): string {
  const sig = JSON.stringify({
    scope,
    e: data.edges.length,
    v: data.villages.length,
    f: data.facilities.map((x) => [x.id, x.is_active, x.nearest_node_id]),
    c: data.confirmed_edges,
    h: data.hazard_edges,
    ip: (data.impact_points ?? []).map((x) => [x.event_id, x.edge_id, x.score]),
    s: data.snapshots.map((x) => [x.id, x.fetched_at]),
  });
  return `W/"${crypto.createHash("sha1").update(sig).digest("hex").slice(0, 16)}"`;
}

export function invalidateGraphCache() {
  graphCache.public = null;
  graphCache.coordinator = null;
  cachedVulnerability = null;
}

export async function loadGraphEntry(): Promise<CachedEntry> {
  if (!isConfigured()) {
    throw new ApiError(
      503,
      "Data wilayah belum terhubung. Pengelola perlu mengaktifkan koneksi Supabase.",
      "not_configured"
    );
  }

  const profile = await currentProfile();
  const scope: CacheScope = profile?.role === "admin" ? "coordinator" : "public";
  const now = Date.now();
  const hit = graphCache[scope];
  if (hit && hit.expiresAt > now) {
    return hit;
  }

  const running = inflight[scope];
  if (running) return running;

  const task = (async () => {
    try {
      const db = await serverClient();
      const { data, error } = await db.rpc("graph_snapshot", { area_code: "bandung-raya" });
      checkDb(error);
      const compact = compactGraph(data as GraphData);
      const impactPoints = await estimateLandslideRoadImpacts(compact);
      compact.impact_points = impactPoints;

      // Replace broad CHECK_AREA circle intersections with DEM-targeted 1-point road impacts,
      // while preserving any OFFICIAL_AREA (e.g. volcano crater radius) intersections.
      const hasCheckArea = compact.hazards.some(
        (h) => h.zone_kind === "CHECK_AREA" && !freshness(h).expired
      );
      if (hasCheckArea || impactPoints.length > 0) {
        const officialZones = compact.hazards.filter(
          (h) => h.zone_kind === "OFFICIAL_AREA" && !freshness(h).expired
        );
        const targeted = new Set<number>(impactPoints.map((p) => p.edge_id));
        if (officialZones.length > 0) {
          for (const edgeId of compact.hazard_edges) {
            const edge = compact.edges.find((e) => e.id === edgeId);
            if (!edge?.geometry.coordinates.length) continue;
            const mid = edge.geometry.coordinates[Math.floor(edge.geometry.coordinates.length / 2)];
            if (officialZones.some((z) => pointInGeo(mid[0], mid[1], z.geometry))) {
              targeted.add(edgeId);
            }
          }
        }
        compact.hazard_edges = [...targeted];
      }

      const entry: CachedEntry = {
        data: compact,
        etag: computeEtag(compact, scope),
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      graphCache[scope] = entry;

      // Trigger non-blocking background MAGMA sync only if snapshots are missing or older than MAGMA_SYNC_INTERVAL_MIN
      const newestSnapshotAt = compact.snapshots.reduce<string | null>((latest, s) => {
        if (!latest || Date.parse(s.fetched_at) > Date.parse(latest)) return s.fetched_at;
        return latest;
      }, null);
      maybeTriggerBackgroundMagmaSync(newestSnapshotAt, invalidateGraphCache);

      return entry;
    } finally {
      inflight[scope] = null;
    }
  })();

  inflight[scope] = task;
  return task;
}

export async function loadGraph(): Promise<GraphData> {
  return (await loadGraphEntry()).data;
}

export async function loadVulnerability() {
  const entry = await loadGraphEntry();
  if (cachedVulnerability && cachedVulnerability.etag === entry.etag) {
    return cachedVulnerability.result;
  }
  const result = vulnerability(entry.data);
  cachedVulnerability = { etag: entry.etag, result };
  return result;
}
