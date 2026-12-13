import type * as Leaflet from "leaflet";

export type BasemapId = "osm" | "topo" | "hybrid" | "imagery" | "roads" | "dark";
export type TerrainMode = "hillshade" | "slope" | "elevation";

export type TerrainConfig = {
  enabled: boolean;
  mode: TerrainMode;
  opacity: number; // 15..90
  azimuth: number; // 0..360 deg (sun compass direction)
  altitude: number; // 15..75 deg (sun elevation angle)
  exaggeration: number; // 0.5..4.0 (vertical z-factor)
  minSlopeDeg: number; // 10..35 deg (minimum slope shaded in slope mode)
};

export type MagmaWmsConfig = {
  enabled: boolean;
  layerName: string;
  opacity: number; // 20..95
};

export type MapLayersState = {
  basemap: BasemapId;
  impactedOnly: boolean;
  roads: boolean;
  villages: boolean;
  facilities: boolean;
  boundaries: boolean;
  hazards: boolean;
  opacity: number;
  terrain: TerrainConfig;
  magmaWms: MagmaWmsConfig;
};

export type BasemapOption = {
  id: BasemapId;
  group: "utama" | "tambahan";
  name: string;
  subtitle: string;
  shortcut: string;
  url: string;
  overlayUrl?: string;
  overlayAttribution?: string;
  attribution: string;
  maxZoom: number;
  maxNativeZoom?: number;
  previewStyle: string;
};

export const BASEMAPS: BasemapOption[] = [
  {
    id: "topo",
    group: "utama",
    name: "Topografi",
    subtitle: "Kontur & relief OpenTopoMap",
    shortcut: "T",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution:
      'Map data: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM | Style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
    maxZoom: 19,
    maxNativeZoom: 17,
    previewStyle: "linear-gradient(135deg, #d7e5c5 0%, #ede6cf 50%, #c8b89a 100%)",
  },
  {
    id: "hybrid",
    group: "utama",
    name: "Hybrid",
    subtitle: "Citra satelit + label batas & tempat",
    shortcut: "H",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    overlayAttribution: "Labels &copy; Esri",
    attribution:
      "Tiles &copy; Esri &mdash; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
    maxNativeZoom: 18,
    previewStyle: "linear-gradient(135deg, #28412f 0%, #3f5a44 55%, #6a7d5c 100%)",
  },
  {
    id: "imagery",
    group: "utama",
    name: "Citra Satelit",
    subtitle: "Esri World Imagery tanpa label",
    shortcut: "I",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri &mdash; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
    maxNativeZoom: 18,
    previewStyle: "linear-gradient(135deg, #1f3326 0%, #2d4635 60%, #4e6346 100%)",
  },
  {
    id: "roads",
    group: "utama",
    name: "Peta Jalan Ringkas",
    subtitle: "Latar terang minimalis Esri Light Gray",
    shortcut: "R",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    overlayAttribution: "Labels &copy; Esri",
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors",
    maxZoom: 19,
    maxNativeZoom: 16,
    previewStyle: "linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 55%, #d1d5db 100%)",
  },
  {
    id: "dark",
    group: "utama",
    name: "Peta Gelap",
    subtitle: "Latar gelap minimalis Esri Dark Gray",
    shortcut: "D",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    overlayAttribution: "Labels &copy; Esri",
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, OpenStreetMap contributors",
    maxZoom: 19,
    maxNativeZoom: 16,
    previewStyle: "linear-gradient(135deg, #16181d 0%, #23272f 55%, #343a46 100%)",
  },
  {
    id: "osm",
    group: "tambahan",
    name: "OpenStreetMap",
    subtitle: "Peta standar jalan & fasilitas publik",
    shortcut: "O",
    url: process.env.NEXT_PUBLIC_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      process.env.NEXT_PUBLIC_TILE_ATTRIBUTION ||
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maxZoom: 19,
    previewStyle: "linear-gradient(135deg, #e7efe2 0%, #f5f1e6 50%, #cde0f5 100%)",
  },
];

export const DEFAULT_TERRAIN: TerrainConfig = {
  enabled: false,
  mode: "hillshade",
  opacity: 50,
  azimuth: 315,
  altitude: 45,
  exaggeration: 1.8,
  minSlopeDeg: 15,
};

export const DEFAULT_MAGMA_WMS: MagmaWmsConfig = {
  enabled: false,
  layerName: "stakeholder_pvmbg:Jabar_Zonasi",
  opacity: 55,
};

export const MAGMA_WMS_PRESETS = [
  {
    id: "stakeholder_pvmbg:Jabar_Zonasi",
    label: "Zonasi Gerakan Tanah Jabar",
    note: "Contoh resmi dokumentasi MAGMA Open API (Jabar_Zonasi)",
  },
] as const;

// Submission-safe default: OpenStreetMap is the only basemap enabled by default.
// Other providers remain opt-in and are never required for the core workflow.
export const DEFAULT_LAYERS: MapLayersState = {
  basemap: "osm",
  impactedOnly: true,
  roads: true,
  villages: true,
  facilities: true,
  boundaries: false,
  hazards: true,
  opacity: 70,
  terrain: DEFAULT_TERRAIN,
  magmaWms: DEFAULT_MAGMA_WMS,
};

const STORAGE_KEY = "lokaakses-layers-v5";

export function loadLayersState(defaultBasemap: BasemapId = DEFAULT_LAYERS.basemap): MapLayersState {
  const fallback: MapLayersState = { ...DEFAULT_LAYERS, basemap: defaultBasemap };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MapLayersState>;
    const validBasemap = BASEMAPS.some((b) => b.id === parsed.basemap)
      ? (parsed.basemap as BasemapId)
      : defaultBasemap;
    return {
      ...fallback,
      ...parsed,
      basemap: validBasemap,
      terrain: {
        ...DEFAULT_TERRAIN,
        ...(parsed.terrain ?? {}),
      },
      magmaWms: {
        ...DEFAULT_MAGMA_WMS,
        ...(parsed.magmaWms ?? {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveLayersState(state: MapLayersState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* Ignore private browsing storage errors */
  }
}

// Decoded Terrarium DEM tile cache (key = "z/x/y", value = 256*256 elevation meters)
const DEM_CACHE_LIMIT = 140;
const demCache = new Map<string, Float32Array>();
const demPending = new Map<string, Promise<Float32Array>>();

function fetchTerrariumElevation(z: number, x: number, y: number): Promise<Float32Array> {
  const key = `${z}/${x}/${y}`;
  const hit = demCache.get(key);
  if (hit) {
    // Refresh LRU order
    demCache.delete(key);
    demCache.set(key, hit);
    return Promise.resolve(hit);
  }
  const inflight = demPending.get(key);
  if (inflight) return inflight;

  const promise = new Promise<Float32Array>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const off = document.createElement("canvas");
        off.width = 256;
        off.height = 256;
        const ctx = off.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Canvas 2D tidak tersedia");
        ctx.drawImage(img, 0, 0, 256, 256);
        const rgba = ctx.getImageData(0, 0, 256, 256).data;
        const elev = new Float32Array(256 * 256);
        for (let i = 0, p = 0; i < elev.length; i++, p += 4) {
          elev[i] = rgba[p] * 256 + rgba[p + 1] + rgba[p + 2] / 256 - 32768;
        }
        if (demCache.size >= DEM_CACHE_LIMIT) {
          const oldest = demCache.keys().next().value;
          if (oldest) demCache.delete(oldest);
        }
        demCache.set(key, elev);
        resolve(elev);
      } catch (err) {
        reject(err);
      } finally {
        demPending.delete(key);
      }
    };
    img.onerror = () => {
      demPending.delete(key);
      reject(new Error("Tile elevasi terrain tidak dapat dimuat"));
    };
    img.src = `/api/terrain/${z}/${x}/${y}`;
  });

  demPending.set(key, promise);
  return promise;
}

function tileCenterLatRad(z: number, y: number) {
  const n = Math.PI - (2 * Math.PI * (y + 0.5)) / Math.pow(2, z);
  return Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function elevationColor(meters: number): [number, number, number] {
  // Hypsometric bands calibrated for Bandung Basin (~650m) up to Tangkuban Parahu / Patuha (~2400m)
  const stops: [number, [number, number, number]][] = [
    [400, [134, 189, 134]],
    [700, [182, 214, 146]],
    [1000, [232, 223, 152]],
    [1400, [224, 181, 120]],
    [1850, [191, 136, 98]],
    [2300, [156, 121, 110]],
    [2700, [226, 226, 232]],
  ];
  if (meters <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (meters <= stops[i][0]) {
      const [e0, c0] = stops[i - 1];
      const [e1, c1] = stops[i];
      const t = (meters - e0) / (e1 - e0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * t),
        Math.round(c0[1] + (c1[1] - c0[1]) * t),
        Math.round(c0[2] + (c1[2] - c0[2]) * t),
      ];
    }
  }
  return stops[stops.length - 1][1];
}

function renderTerrainCanvas(
  canvas: HTMLCanvasElement,
  elev: Float32Array,
  z: number,
  yTile: number,
  config: TerrainConfig
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const img = ctx.createImageData(256, 256);
  const out = img.data;

  const latRad = tileCenterLatRad(z, yTile);
  const metersPerPx = (156543.03392 * Math.cos(latRad)) / Math.pow(2, z);
  const cell = Math.max(1, metersPerPx);

  // Convert compass azimuth (0=N, 90=E, 315=NW) and sun altitude to Horn hillshade angles
  const zenithRad = ((90 - config.altitude) * Math.PI) / 180;
  const azMathRad = (((360 - config.azimuth + 90) % 360) * Math.PI) / 180;
  const cosZ = Math.cos(zenithRad);
  const sinZ = Math.sin(zenithRad);
  const zFactor = config.exaggeration;

  for (let row = 0; row < 256; row++) {
    const r0 = row > 0 ? row - 1 : 0;
    const r2 = row < 255 ? row + 1 : 255;
    for (let col = 0; col < 256; col++) {
      const c0 = col > 0 ? col - 1 : 0;
      const c2 = col < 255 ? col + 1 : 255;

      const a = elev[r0 * 256 + c0];
      const b = elev[r0 * 256 + col];
      const c = elev[r0 * 256 + c2];
      const d = elev[row * 256 + c0];
      const e = elev[row * 256 + col];
      const f = elev[row * 256 + c2];
      const g = elev[r2 * 256 + c0];
      const h = elev[r2 * 256 + col];
      const k = elev[r2 * 256 + c2];

      const dzdx = (c + 2 * f + k - (a + 2 * d + g)) / (8 * cell);
      const dzdy = (g + 2 * h + k - (a + 2 * b + c)) / (8 * cell);
      const p = (row * 256 + col) * 4;

      if (config.mode === "slope") {
        const slopeDeg = (Math.atan(Math.hypot(dzdx, dzdy)) * 180) / Math.PI;
        if (slopeDeg < config.minSlopeDeg) {
          out[p + 3] = 0;
        } else if (slopeDeg < 25) {
          out[p] = 250;
          out[p + 1] = 204;
          out[p + 2] = 21;
          out[p + 3] = 175;
        } else if (slopeDeg < 35) {
          out[p] = 249;
          out[p + 1] = 115;
          out[p + 2] = 22;
          out[p + 3] = 205;
        } else if (slopeDeg < 45) {
          out[p] = 229;
          out[p + 1] = 72;
          out[p + 2] = 77;
          out[p + 3] = 225;
        } else {
          out[p] = 126;
          out[p + 1] = 34;
          out[p + 2] = 206;
          out[p + 3] = 240;
        }
        continue;
      }

      const slopeRad = Math.atan(zFactor * Math.hypot(dzdx, dzdy));
      const aspectRad = Math.atan2(dzdy, -dzdx);
      const shade = Math.max(
        0,
        Math.min(1, cosZ * Math.cos(slopeRad) + sinZ * Math.sin(slopeRad) * Math.cos(azMathRad - aspectRad))
      );

      if (config.mode === "hillshade") {
        // Neutral shadow/highlight shading that preserves basemap legibility
        const lum = Math.round(shade * 255);
        const delta = Math.abs(shade - 0.65);
        out[p] = lum;
        out[p + 1] = lum;
        out[p + 2] = Math.min(255, lum + 6);
        out[p + 3] = Math.min(235, Math.round(70 + delta * 260));
      } else {
        const [rC, gC, bC] = elevationColor(e);
        const light = 0.62 + shade * 0.55;
        out[p] = Math.min(255, Math.round(rC * light));
        out[p + 1] = Math.min(255, Math.round(gC * light));
        out[p + 2] = Math.min(255, Math.round(bC * light));
        out[p + 3] = 215;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

export interface TerrainLayerHandle extends Leaflet.GridLayer {
  updateTerrainConfig: (next: TerrainConfig) => void;
}

export function createTerrainShadingLayer(
  L: typeof Leaflet,
  initial: TerrainConfig,
  onError?: (msg: string) => void
): TerrainLayerHandle {
  let config = { ...initial };
  const activeTiles = new Map<
    string,
    { canvas: HTMLCanvasElement; z: number; x: number; y: number; coordsZ: number; coordsX: number; coordsY: number }
  >();

  function paintTile(
    tile: HTMLCanvasElement,
    elev: Float32Array,
    z: number,
    y: number,
    coordsZ: number,
    coordsX: number,
    coordsY: number
  ) {
    const scale = Math.pow(2, coordsZ - z);
    if (scale === 1) {
      renderTerrainCanvas(tile, elev, z, y, config);
    } else {
      const parent = document.createElement("canvas");
      parent.width = 256;
      parent.height = 256;
      renderTerrainCanvas(parent, elev, z, y, config);
      const ctx = tile.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, 256, 256);
      const subX = (coordsX % scale) * (256 / scale);
      const subY = (coordsY % scale) * (256 / scale);
      ctx.drawImage(parent, subX, subY, 256 / scale, 256 / scale, 0, 0, 256, 256);
    }
  }

  const TerrainGrid = L.GridLayer.extend({
    createTile(coords: Leaflet.Coords, done: Leaflet.DoneCallback) {
      const tile = document.createElement("canvas");
      tile.width = 256;
      tile.height = 256;

      // Terrarium DEM has native resolution up to z=15; clamp higher zooms cleanly
      const maxDemZ = 15;
      const z = Math.min(coords.z, maxDemZ);
      const scale = Math.pow(2, coords.z - z);
      const x = Math.floor(coords.x / scale);
      const y = Math.floor(coords.y / scale);
      const key = `${coords.z}/${coords.x}/${coords.y}`;
      activeTiles.set(key, {
        canvas: tile,
        z,
        x,
        y,
        coordsZ: coords.z,
        coordsX: coords.x,
        coordsY: coords.y,
      });

      fetchTerrariumElevation(z, x, y)
        .then((elev) => {
          paintTile(tile, elev, z, y, coords.z, coords.x, coords.y);
          done(undefined, tile);
        })
        .catch(() => {
          onError?.("Sebagian shading terrain DEM tidak dapat dimuat.");
          done(undefined, tile);
        });

      return tile;
    },
  });

  const layer = new (TerrainGrid as unknown as new (opts: Leaflet.GridLayerOptions) => TerrainLayerHandle)({
    tileSize: 256,
    opacity: config.opacity / 100,
    zIndex: 250,
    attribution:
      'Elevation: <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles (Mapzen/SRTM)</a>',
  });

  layer.on("tileunload", (evt: Leaflet.TileEvent) => {
    const key = `${evt.coords.z}/${evt.coords.x}/${evt.coords.y}`;
    activeTiles.delete(key);
  });

  layer.updateTerrainConfig = (next: TerrainConfig) => {
    const prev = config;
    config = { ...next };
    layer.setOpacity(config.opacity / 100);
    const shaderChanged =
      prev.mode !== config.mode ||
      prev.azimuth !== config.azimuth ||
      prev.altitude !== config.altitude ||
      prev.exaggeration !== config.exaggeration ||
      prev.minSlopeDeg !== config.minSlopeDeg;

    if (!shaderChanged) return;

    // Instant <15ms re-render from decoded DEM cache without refetching a single tile!
    for (const entry of activeTiles.values()) {
      const cached = demCache.get(`${entry.z}/${entry.x}/${entry.y}`);
      if (!cached) continue;
      paintTile(entry.canvas, cached, entry.z, entry.y, entry.coordsZ, entry.coordsX, entry.coordsY);
    }
  };

  return layer;
}
