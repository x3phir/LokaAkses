import https from "node:https";
import { inflateSync } from "node:zlib";
import type { GraphData, LandslideRoadImpact, Point, RoadEdge } from "./domain";
import { freshness } from "./domain";
import { haversine } from "./graph";
import type { MagmaGroundMovementItem, MagmaGroundMovementSnapshotPayload } from "./magma";

const DEM_ZOOM = 13; // ~19m/px at Bandung Raya (matches native 30m SRTM/ALOS Terrarium DEM)
const SEARCH_RADIUS_M = 650;
const MIN_SCORE_THRESHOLD = 0.42;
const DEM_CACHE_LIMIT = 64;
const DEM_FAIL_BACKOFF_MS = 120_000;
const ELEV_POINT_CACHE_LIMIT = 4_000;
const SLOPE_STEP_M = 90; // Matches Copernicus GLO-90 DEM pixel spacing for reliable gradient

const demTileCache = new Map<string, Float32Array>();
const demInflight = new Map<string, Promise<Float32Array | null>>();
const demFailedAt = new Map<string, number>();
const elevPointCache = new Map<string, number>();

export interface ElevationSampler {
  prefetch?(points: Point[]): Promise<void>;
  elevation(lat: number, lon: number): Promise<number | null>;
  slopeAndAspect(lat: number, lon: number): Promise<{ slopeDeg: number; aspectDeg: number } | null>;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure Node.js (node:zlib) PNG decoder for 8-bit 256x256 Mapzen Terrarium elevation tiles.
 * Avoids native addon dependencies (e.g. sharp) that trigger Turbopack symlink errors on Windows.
 */
function decodeTerrariumPng(png: Buffer): Float32Array | null {
  if (png.length < 33 || png.readUInt32BE(0) !== 0x89504e47 || png.readUInt32BE(4) !== 0x0d0a1a0a) {
    return null;
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Buffer | null = null;
  const idatChunks: Buffer[] = [];

  let offset = 8;
  while (offset + 12 <= png.length) {
    const len = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > png.length) break;

    if (type === "IHDR" && len >= 13) {
      width = png.readUInt32BE(dataStart);
      height = png.readUInt32BE(dataStart + 4);
      bitDepth = png[dataStart + 8];
      colorType = png[dataStart + 9];
      interlace = png[dataStart + 12];
    } else if (type === "PLTE") {
      palette = png.subarray(dataStart, dataEnd);
    } else if (type === "IDAT") {
      idatChunks.push(png.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }
    offset = dataEnd + 4;
  }

  if (width !== 256 || height !== 256 || bitDepth !== 8 || interlace !== 0 || !idatChunks.length) {
    return null;
  }
  const bpp = colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 3 ? 1 : 0;
  if (bpp === 0 || (colorType === 3 && !palette)) return null;

  const inflated = inflateSync(Buffer.concat(idatChunks));
  const stride = width * bpp;
  if (inflated.length < height * (stride + 1)) return null;

  const prev = new Uint8Array(stride);
  const curr = new Uint8Array(stride);
  const elev = new Float32Array(width * height);

  let inPos = 0;
  for (let row = 0; row < height; row++) {
    const filter = inflated[inPos++];
    for (let i = 0; i < stride; i++) {
      const x = inflated[inPos++];
      const a = i >= bpp ? curr[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      if (filter === 0) curr[i] = x;
      else if (filter === 1) curr[i] = (x + a) & 0xff;
      else if (filter === 2) curr[i] = (x + b) & 0xff;
      else if (filter === 3) curr[i] = (x + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) curr[i] = (x + paethPredictor(a, b, c)) & 0xff;
      else return null;
    }
    const rowBase = row * width;
    if (colorType === 3 && palette) {
      for (let col = 0; col < width; col++) {
        const pi = curr[col] * 3;
        elev[rowBase + col] = palette[pi] * 256 + palette[pi + 1] + palette[pi + 2] / 256 - 32768;
      }
    } else {
      for (let col = 0, p = 0; col < width; col++, p += bpp) {
        elev[rowBase + col] = curr[p] * 256 + curr[p + 1] + curr[p + 2] / 256 - 32768;
      }
    }
    prev.set(curr);
  }
  return elev;
}

function latLonToTileFloat(lat: number, lon: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function httpsGetBufferIpv4(url: string, timeoutMs = 6_000): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const req = https.get(url, { family: 4, timeout: timeoutMs }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve(null);
        return;
      }
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
      res.on("error", () => resolve(null));
    });
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
    req.on("error", () => resolve(null));
  });
}

async function fetchDemTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  const key = `${z}/${x}/${y}`;
  const hit = demTileCache.get(key);
  if (hit) return hit;

  const failedTs = demFailedAt.get(key);
  if (failedTs && Date.now() - failedTs < DEM_FAIL_BACKOFF_MS) return null;

  const pending = demInflight.get(key);
  if (pending) return pending;

  const task = (async () => {
    try {
      const png = await httpsGetBufferIpv4(
        `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`
      );
      if (!png) {
        demFailedAt.set(key, Date.now());
        return null;
      }
      const elev = decodeTerrariumPng(png);
      if (!elev) {
        demFailedAt.set(key, Date.now());
        return null;
      }
      demFailedAt.delete(key);
      if (demTileCache.size >= DEM_CACHE_LIMIT) {
        const oldest = demTileCache.keys().next().value;
        if (oldest) demTileCache.delete(oldest);
      }
      demTileCache.set(key, elev);
      return elev;
    } catch {
      demFailedAt.set(key, Date.now());
      return null;
    } finally {
      demInflight.delete(key);
    }
  })();

  demInflight.set(key, task);
  return task;
}

function pointKey(lat: number, lon: number): string {
  return `${lat.toFixed(5)},${lon.toFixed(5)}`;
}

function slopeNeighbors(lat: number, lon: number): { n: Point; s: Point; e: Point; w: Point } {
  const dLat = SLOPE_STEP_M / 111_320;
  const dLon = SLOPE_STEP_M / (111_320 * Math.cos((lat * Math.PI) / 180));
  return {
    n: { latitude: lat + dLat, longitude: lon },
    s: { latitude: lat - dLat, longitude: lon },
    e: { latitude: lat, longitude: lon + dLon },
    w: { latitude: lat, longitude: lon - dLon },
  };
}

let openMeteoFailedAt = 0;

async function fetchOpenMeteoBatch(points: Point[]): Promise<boolean> {
  if (!points.length) return true;
  if (openMeteoFailedAt && Date.now() - openMeteoFailedAt < DEM_FAIL_BACKOFF_MS) return false;

  const missing: { key: string; lat: number; lon: number }[] = [];
  const seen = new Set<string>();
  for (const pt of points) {
    const k = pointKey(pt.latitude, pt.longitude);
    if (seen.has(k) || elevPointCache.has(k)) continue;
    seen.add(k);
    missing.push({ key: k, lat: Number(pt.latitude.toFixed(5)), lon: Number(pt.longitude.toFixed(5)) });
  }
  if (!missing.length) return true;

  try {
    for (let i = 0; i < missing.length; i += 95) {
      const chunk = missing.slice(i, i + 95);
      const lats = chunk.map((p) => p.lat).join(",");
      const lons = chunk.map((p) => p.lon).join(",");
      const res = await fetch(
        `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`,
        { signal: AbortSignal.timeout(6_000) }
      );
      if (!res.ok) {
        openMeteoFailedAt = Date.now();
        return false;
      }
      const json = (await res.json()) as { elevation?: unknown };
      if (!Array.isArray(json.elevation) || json.elevation.length !== chunk.length) {
        openMeteoFailedAt = Date.now();
        return false;
      }
      for (let j = 0; j < chunk.length; j++) {
        const val = Number(json.elevation[j]);
        if (Number.isFinite(val)) {
          if (elevPointCache.size >= ELEV_POINT_CACHE_LIMIT) {
            const oldest = elevPointCache.keys().next().value;
            if (oldest) elevPointCache.delete(oldest);
          }
          elevPointCache.set(chunk[j].key, val);
        }
      }
    }
    openMeteoFailedAt = 0;
    return true;
  } catch {
    openMeteoFailedAt = Date.now();
    return false;
  }
}

export const terrariumSampler: ElevationSampler = {
  async elevation(lat: number, lon: number) {
    const { x, y } = latLonToTileFloat(lat, lon, DEM_ZOOM);
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const grid = await fetchDemTile(DEM_ZOOM, tx, ty);
    if (!grid) return null;

    const px = Math.max(0, Math.min(254.999, (x - tx) * 256));
    const py = Math.max(0, Math.min(254.999, (y - ty) * 256));
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const fx = px - x0;
    const fy = py - y0;

    const v00 = grid[y0 * 256 + x0];
    const v10 = grid[y0 * 256 + x0 + 1];
    const v01 = grid[(y0 + 1) * 256 + x0];
    const v11 = grid[(y0 + 1) * 256 + x0 + 1];
    return v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
  },

  async slopeAndAspect(lat: number, lon: number) {
    const { x, y } = latLonToTileFloat(lat, lon, DEM_ZOOM);
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const grid = await fetchDemTile(DEM_ZOOM, tx, ty);
    if (!grid) return null;

    const col = Math.max(1, Math.min(254, Math.floor((x - tx) * 256)));
    const row = Math.max(1, Math.min(254, Math.floor((y - ty) * 256)));
    const cellM = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, DEM_ZOOM);

    const a = grid[(row - 1) * 256 + (col - 1)];
    const b = grid[(row - 1) * 256 + col];
    const c = grid[(row - 1) * 256 + (col + 1)];
    const d = grid[row * 256 + (col - 1)];
    const f = grid[row * 256 + (col + 1)];
    const g = grid[(row + 1) * 256 + (col - 1)];
    const h = grid[(row + 1) * 256 + col];
    const k = grid[(row + 1) * 256 + (col + 1)];

    // Horn 3x3 gradient (positive x = East, positive y = South in slippy tile coordinates)
    const dzdx = (c + 2 * f + k - (a + 2 * d + g)) / (8 * cellM);
    const dzdy = (g + 2 * h + k - (a + 2 * b + c)) / (8 * cellM);
    const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;

    // Downslope vector points toward (-dzdx East, -dzdy South = +dzdy North)
    // Compass bearing (0=N, 90=E, 180=S, 270=W)
    const eastDown = -dzdx;
    const northDown = dzdy;
    const aspectDeg = ((Math.atan2(eastDown, northDown) * 180) / Math.PI + 360) % 360;
    return { slopeDeg, aspectDeg };
  },
};

/**
 * Default hybrid DEM sampler: batches all coordinates in 1 fast Open-Meteo Copernicus DEM call,
 * with AWS Mapzen Terrarium PNG tiles as automatic fallback.
 */
export const defaultDemSampler: ElevationSampler = {
  async prefetch(points: Point[]) {
    await fetchOpenMeteoBatch(points);
  },

  async elevation(lat: number, lon: number) {
    const hit = elevPointCache.get(pointKey(lat, lon));
    if (hit !== undefined) return hit;
    const ok = await fetchOpenMeteoBatch([{ latitude: lat, longitude: lon }]);
    if (ok) {
      const v = elevPointCache.get(pointKey(lat, lon));
      if (v !== undefined) return v;
    }
    return terrariumSampler.elevation(lat, lon);
  },

  async slopeAndAspect(lat: number, lon: number) {
    const nb = slopeNeighbors(lat, lon);
    const needed = [nb.n, nb.s, nb.e, nb.w];
    const allCached = needed.every((p) => elevPointCache.has(pointKey(p.latitude, p.longitude)));
    if (!allCached) {
      await fetchOpenMeteoBatch(needed);
    }
    const zN = elevPointCache.get(pointKey(nb.n.latitude, nb.n.longitude));
    const zS = elevPointCache.get(pointKey(nb.s.latitude, nb.s.longitude));
    const zE = elevPointCache.get(pointKey(nb.e.latitude, nb.e.longitude));
    const zW = elevPointCache.get(pointKey(nb.w.latitude, nb.w.longitude));
    if (zN !== undefined && zS !== undefined && zE !== undefined && zW !== undefined) {
      const dzdx = (zE - zW) / (2 * SLOPE_STEP_M); // East gradient
      const dzdy = (zN - zS) / (2 * SLOPE_STEP_M); // North gradient
      const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;
      // Downslope vector = (-dzdx East, -dzdy North)
      const aspectDeg = ((Math.atan2(-dzdx, -dzdy) * 180) / Math.PI + 360) % 360;
      return { slopeDeg, aspectDeg };
    }
    return terrariumSampler.slopeAndAspect(lat, lon);
  },
};

/** Exact closest point on a LineString edge to a target point (local tangent-plane projection). */
export function closestPointOnEdge(
  point: Point,
  edge: Pick<RoadEdge, "geometry">
): { latitude: number; longitude: number; distance_m: number } {
  const coords = edge.geometry.coordinates;
  const cosLat = Math.cos((point.latitude * Math.PI) / 180);
  const px = point.longitude * cosLat;
  const py = point.latitude;

  let bestLat = coords[0][1];
  let bestLon = coords[0][0];
  let bestSq = Infinity;

  for (let i = 1; i < coords.length; i++) {
    const ax = coords[i - 1][0] * cosLat;
    const ay = coords[i - 1][1];
    const bx = coords[i][0] * cosLat;
    const by = coords[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq > 0 ? ((px - ax) * dx + (py - ay) * dy) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const sq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (sq < bestSq) {
      bestSq = sq;
      bestLat = cy;
      bestLon = cx / cosLat;
    }
  }

  return {
    latitude: Math.round(bestLat * 1e6) / 1e6,
    longitude: Math.round(bestLon * 1e6) / 1e6,
    distance_m: Math.round(haversine(point, { latitude: bestLat, longitude: bestLon })),
  };
}

function bearingDeg(from: Point, to: Point): number {
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const dLon = ((to.longitude - from.longitude) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function parseMagmaSusceptibility(text: string | null | undefined): {
  level: "TINGGI" | "MENENGAH" | "RENDAH";
  score: number;
} {
  const s = (text ?? "").toLowerCase();
  if (s.includes("tinggi")) return { level: "TINGGI", score: 1.0 };
  if (s.includes("menengah") || s.includes("sedang")) return { level: "MENENGAH", score: 0.72 };
  return { level: "RENDAH", score: 0.4 };
}

/**
 * Conservative vegetation/openness prior when an ESA WorldCover / Sentinel-2 NDVI raster is not
 * yet attached to road_edges. Higher value = sparser vegetation / higher cut-slope exposure.
 */
function corridorVegetationRisk(edge: RoadEdge, elevationM: number | null): number {
  const highwayBase: Record<string, number> = {
    trunk: 0.82,
    primary: 0.78,
    secondary: 0.72,
    tertiary: 0.65,
    unclassified: 0.56,
    residential: 0.62,
  };
  let risk = highwayBase[edge.highway_type] ?? 0.65;
  // Higher highland slopes (>1,350 m) tend to retain denser canopy unless major road cut
  if (elevationM !== null && elevationM > 1350 && (edge.highway_type === "unclassified" || edge.highway_type === "tertiary")) {
    risk = Math.max(0.4, risk - 0.12);
  }
  return Math.round(risk * 100) / 100;
}

export async function estimateSingleLandslideImpact(
  event: Pick<MagmaGroundMovementItem, "id" | "judul" | "latitude" | "longitude" | "kerentanan" | "deskripsi">,
  edges: RoadEdge[],
  sampler: ElevationSampler = defaultDemSampler
): Promise<LandslideRoadImpact | null> {
  const source: Point = { latitude: event.latitude, longitude: event.longitude };
  const latPad = SEARCH_RADIUS_M / 111_000;
  const lonPad = SEARCH_RADIUS_M / (111_000 * Math.cos((source.latitude * Math.PI) / 180));

  // 1. Pre-filter candidate edges whose bounding box overlaps SEARCH_RADIUS_M
  const candidates: { edge: RoadEdge; closest: ReturnType<typeof closestPointOnEdge> }[] = [];
  for (const edge of edges) {
    const coords = edge.geometry.coordinates;
    if (!coords.length) continue;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLon = Infinity;
    let maxLon = -Infinity;
    for (const c of coords) {
      if (c[1] < minLat) minLat = c[1];
      if (c[1] > maxLat) maxLat = c[1];
      if (c[0] < minLon) minLon = c[0];
      if (c[0] > maxLon) maxLon = c[0];
    }
    if (
      maxLat < source.latitude - latPad ||
      minLat > source.latitude + latPad ||
      maxLon < source.longitude - lonPad ||
      minLon > source.longitude + lonPad
    ) {
      continue;
    }
    const closest = closestPointOnEdge(source, edge);
    if (closest.distance_m <= SEARCH_RADIUS_M) {
      candidates.push({ edge, closest });
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => a.closest.distance_m - b.closest.distance_m);
  const topCandidates = candidates.slice(0, 12);

  // Batch-prefetch all DEM points (crown + 4 slope neighbors + road points + ridge profiles) in 1 call
  if (sampler.prefetch) {
    const batch: Point[] = [source];
    const srcNb = slopeNeighbors(source.latitude, source.longitude);
    batch.push(srcNb.n, srcNb.s, srcNb.e, srcNb.w);
    for (const { closest } of topCandidates) {
      batch.push({ latitude: closest.latitude, longitude: closest.longitude });
      const rdNb = slopeNeighbors(closest.latitude, closest.longitude);
      batch.push(rdNb.n, rdNb.s, rdNb.e, rdNb.w);
      if (closest.distance_m > 45) {
        for (let step = 1; step <= 3; step++) {
          const frac = step / 4;
          batch.push({
            latitude: source.latitude + (closest.latitude - source.latitude) * frac,
            longitude: source.longitude + (closest.longitude - source.longitude) * frac,
          });
        }
      }
    }
    await sampler.prefetch(batch);
  }

  // 2. Sample DEM at landslide crown
  const zSource = await sampler.elevation(source.latitude, source.longitude);
  const sourceTerrain = await sampler.slopeAndAspect(source.latitude, source.longitude);
  const demAvailable = zSource !== null && sourceTerrain !== null;
  const magma = parseMagmaSusceptibility(`${event.kerentanan ?? ""} ${event.deskripsi ?? ""}`);

  let best: LandslideRoadImpact | null = null;

  for (const { edge, closest } of topCandidates) {
    const d = closest.distance_m;
    const target: Point = { latitude: closest.latitude, longitude: closest.longitude };
    const zRoad = demAvailable ? await sampler.elevation(target.latitude, target.longitude) : null;
    const roadTerrain = demAvailable ? await sampler.slopeAndAspect(target.latitude, target.longitude) : null;

    const deltaZ = zSource !== null && zRoad !== null ? Math.round((zSource - zRoad) * 10) / 10 : null;
    const isDirectUndercut = d <= 45;
    let aspectAlignment: number | null = null;
    let slopeDeg: number | null = null;

    if (demAvailable && deltaZ !== null && sourceTerrain) {
      // Hard Physical Gate 1: Reject roads significantly uphill unless within direct roadbed undercut range (<=45m)
      if (!isDirectUndercut && deltaZ < -8) continue;

      // Hard Physical Gate 2: Elevation profile ridge barrier check (sample 3 interior points)
      if (!isDirectUndercut && d > 45) {
        let ridgeBlocked = false;
        const crestLimit = Math.max(zSource!, zRoad!) + 4.5;
        for (let step = 1; step <= 3; step++) {
          const frac = step / 4;
          const mLat = source.latitude + (target.latitude - source.latitude) * frac;
          const mLon = source.longitude + (target.longitude - source.longitude) * frac;
          const zMid = await sampler.elevation(mLat, mLon);
          if (zMid !== null && zMid > crestLimit) {
            ridgeBlocked = true;
            break;
          }
        }
        if (ridgeBlocked) continue;
      }

      // Hard Physical Gate 3: Runout angle (Fahrboschung) check for distant candidates (>120m)
      if (d > 120 && deltaZ < d * 0.05) continue;

      // Compute slope & downslope aspect alignment
      const pathSlopeDeg = d > 1 ? (Math.atan(Math.max(0, deltaZ) / d) * 180) / Math.PI : sourceTerrain.slopeDeg;
      slopeDeg = Math.round(Math.max(sourceTerrain.slopeDeg, roadTerrain?.slopeDeg ?? 0, pathSlopeDeg) * 10) / 10;

      if (isDirectUndercut) {
        aspectAlignment = 1;
      } else {
        const toRoadBearing = bearingDeg(source, target);
        const diffRad = ((toRoadBearing - sourceTerrain.aspectDeg) * Math.PI) / 180;
        // Map cos(diff) from [-1, 1] -> [0, 1], strongly rewarding downslope direction
        aspectAlignment = Math.round(((Math.cos(diffRad) + 1) / 2) * 100) / 100;
      }
    }

    // Multi-criteria weighted score (0..1)
    const distScore = Math.exp(-d / 220);
    const downslopeScore =
      deltaZ === null
        ? 0.55
        : isDirectUndercut
          ? 0.95
          : Math.min(1, Math.max(0, (deltaZ + 4) / 36)) * 0.5 + (aspectAlignment ?? 0.5) * 0.5;
    const slopeScore = slopeDeg === null ? 0.55 : Math.min(1, Math.max(0, (slopeDeg - 6) / 30));
    const vegRisk = corridorVegetationRisk(edge, zRoad);

    const score =
      Math.round(
        (0.35 * distScore + 0.25 * downslopeScore + 0.2 * slopeScore + 0.1 * vegRisk + 0.1 * magma.score) * 100
      ) / 100;

    if (score < MIN_SCORE_THRESHOLD) continue;

    if (!best || score > best.score) {
      best = {
        event_id: event.id,
        event_title: event.judul,
        source_latitude: source.latitude,
        source_longitude: source.longitude,
        edge_id: edge.id,
        edge_name: edge.name,
        latitude: closest.latitude,
        longitude: closest.longitude,
        distance_m: d,
        source_elevation_m: zSource !== null ? Math.round(zSource) : null,
        road_elevation_m: zRoad !== null ? Math.round(zRoad) : null,
        delta_z_m: deltaZ,
        slope_deg: slopeDeg,
        aspect_alignment: aspectAlignment,
        vegetation_risk: vegRisk,
        vegetation_source: "corridor_estimate",
        magma_susceptibility: magma.level,
        score,
        mechanism: isDirectUndercut ? "ROADBED_UNDERCUT" : "DOWNSLOPE_RUNOUT",
        dem_available: demAvailable,
      };
    }
  }

  return best;
}

/**
 * Computes targeted 1-point road impacts for all active (non-expired) MAGMA ground_movement events
 * inside the study area graph.
 */
export async function estimateLandslideRoadImpacts(
  data: GraphData,
  sampler: ElevationSampler = defaultDemSampler,
  now = Date.now()
): Promise<LandslideRoadImpact[]> {
  const gmSnap = data.snapshots.find((s) => s.endpoint_key === "ground_movement");
  if (!gmSnap || freshness(gmSnap, now).expired) return [];

  const payload = gmSnap.payload_json as MagmaGroundMovementSnapshotPayload | null;
  const events = Array.isArray(payload?.data) ? payload.data : [];
  if (!events.length) return [];

  const validEvents = events.filter(
    (ev) => Number.isFinite(ev.latitude) && Number.isFinite(ev.longitude)
  );
  const results = await Promise.all(
    validEvents.map((ev) => estimateSingleLandslideImpact(ev, data.edges, sampler))
  );
  return results.filter((hit): hit is LandslideRoadImpact => hit !== null);
}
