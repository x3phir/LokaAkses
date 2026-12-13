"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Eye, Info, Layers, LocateFixed, MapPin, Maximize2, Minimize2, Search, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/uistacks/button";
import { useApp } from "./providers";
import { FACILITY_LABEL, SOURCE, STATUS_LABEL, freshness, type AccessStatus, type Point, type RoadEdge } from "@/lib/domain";
import {
  VOLCANO_LEVEL_LABEL,
  stripHtml,
  type MagmaEarthquakeSnapshotPayload,
  type MagmaGroundMovementSnapshotPayload,
  type MagmaVolcanoSnapshotPayload,
} from "@/lib/magma";
import {
  BASEMAPS,
  DEFAULT_LAYERS,
  createTerrainShadingLayer,
  loadLayersState,
  saveLayersState,
  type MapLayersState,
  type TerrainLayerHandle,
} from "@/lib/map-layers";
import { MapLayersPanel } from "./map-layers-panel";

type AreaBounds = {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
};

// Default viewport: Bandung city center (Gedung Sate area), not the wider Cisarua corridor.
const INITIAL_CENTER: [number, number] = [-6.9175, 107.6191];
const INITIAL_ZOOM = 12;
const CLUSTER_ZOOM_LIMIT = 12;
const VILLAGE_CELL_PX = 58;
const FACILITY_CELL_PX = 48;

const REGION_START: Record<string, [number, number]> = {
  "3273": [-6.9147, 107.6098],
  "3204": [-7.0253, 107.5198],
  "3217": [-6.8185, 107.6175],
};

function toAreaBounds(instance: Leaflet.Map): AreaBounds {
  const b = instance.getBounds().pad(0.08);
  return {
    south: b.getSouth(),
    west: b.getWest(),
    north: b.getNorth(),
    east: b.getEast(),
    zoom: instance.getZoom(),
  };
}

function pointInArea(lat: number, lng: number, area: AreaBounds) {
  return lat >= area.south && lat <= area.north && lng >= area.west && lng <= area.east;
}

function edgeInArea(edge: RoadEdge, area: AreaBounds) {
  const coords = edge.geometry.coordinates;
  if (!coords.length) return false;
  const first = coords[0];
  const last = coords[coords.length - 1];
  const mid = coords[Math.floor(coords.length / 2)];
  return (
    pointInArea(first[1], first[0], area) ||
    pointInArea(last[1], last[0], area) ||
    pointInArea(mid[1], mid[0], area)
  );
}

export function MapView({
  selectedId,
  regionId,
  onSelect,
  onPick,
  point,
  routeEdges = [],
  compact = false,
  showRegionPins = false,
}: {
  selectedId?: number;
  regionId?: number;
  onSelect?: (id: number) => void;
  onPick?: (point: Point) => void;
  point?: Point | null;
  routeEdges?: number[];
  compact?: boolean;
  showRegionPins?: boolean;
}) {
  const { data, analysis, mode, setMode, theme, themeHydrated, now } = useApp();
  const reduce = useReducedMotion();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const canvas = useRef<Leaflet.Canvas | null>(null);
  const basemapGroup = useRef<Leaflet.LayerGroup | null>(null);
  const terrainLayer = useRef<TerrainLayerHandle | null>(null);
  const wmsLayer = useRef<Leaflet.TileLayer.WMS | null>(null);
  const vectorGroup = useRef<Leaflet.LayerGroup | null>(null);
  const markerGroup = useRef<Leaflet.LayerGroup | null>(null);
  const programmaticMove = useRef(false);
  const prevTheme = useRef<"light" | "dark" | null>(null);
  const regionPinsFitted = useRef(false);
  const prevImpactedOnly = useRef<boolean | null>(null);

  const [ready, setReady] = useState(false);
  const [activeArea, setActiveArea] = useState<AreaBounds | null>(null);
  const [areaDirty, setAreaDirty] = useState(false);
  const [shownVillages, setShownVillages] = useState(0);
  const [shownFacilities, setShownFacilities] = useState(0);
  const [panel, setPanel] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [layers, setLayers] = useState<MapLayersState>(DEFAULT_LAYERS);
  const [error, setError] = useState("");
  const [wmsError, setWmsError] = useState("");

  const pick = useRef(onPick);
  const select = useRef(onSelect);
  pick.current = onPick;
  select.current = onSelect;

  const statusById = useMemo(() => {
    const m = new Map<number, AccessStatus>();
    for (const v of analysis?.villages ?? []) m.set(v.id, v.status);
    return m;
  }, [analysis]);

  const impactedFacilityIds = useMemo(() => {
    const set = new Set<number>(analysis?.impacted_facilities ?? []);
    if (selectedId) {
      const sel = analysis?.villages.find((v) => v.id === selectedId);
      if (sel?.facility_id) set.add(sel.facility_id);
    }
    return set;
  }, [analysis, selectedId]);

  const impactedStats = useMemo(() => {
    const villages = (analysis?.villages ?? []).filter(
      (v) =>
        (!regionId || v.region_id === regionId) &&
        (v.status === "ISOLATED" || v.status === "DETOUR")
    );
    const facilities = (data?.facilities ?? []).filter(
      (f) => f.is_active && (!regionId || f.region_id === regionId) && impactedFacilityIds.has(f.id)
    );
    const blockedCount = analysis?.blocked.length ?? 0;
    return {
      villages,
      facilities,
      blockedCount,
      hasAny: villages.length > 0 || facilities.length > 0 || blockedCount > 0,
    };
  }, [analysis, data, regionId, impactedFacilityIds]);

  useEffect(() => {
    const initialTheme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    const basemap = initialTheme === "dark" ? "dark" : "osm";
    setLayers(compact ? { ...DEFAULT_LAYERS, basemap } : loadLayersState(basemap));
  }, [compact]);

  useEffect(() => {
    if (!showRegionPins) return;
    setLayers((current) => (current.impactedOnly ? { ...current, impactedOnly: false } : current));
  }, [showRegionPins]);

  // Follow theme transitions for default street basemaps without overriding satellite/topo choices
  useEffect(() => {
    if (!themeHydrated) return;
    if (prevTheme.current === null) {
      prevTheme.current = theme;
      return;
    }
    if (prevTheme.current === theme) return;
    prevTheme.current = theme;
    setLayers((current) => {
      const nextBasemap =
        theme === "dark" && (current.basemap === "osm" || current.basemap === "roads")
          ? "dark"
          : theme === "light" && current.basemap === "dark"
            ? "osm"
            : current.basemap;
      if (nextBasemap === current.basemap) return current;
      const next: MapLayersState = { ...current, basemap: nextBasemap };
      if (!compact) saveLayersState(next);
      return next;
    });
  }, [compact, theme, themeHydrated]);

  function update(patch: Partial<MapLayersState>) {
    setLayers((current) => {
      const next: MapLayersState = {
        ...current,
        ...patch,
        terrain: patch.terrain ? { ...current.terrain, ...patch.terrain } : current.terrain,
        magmaWms: patch.magmaWms ? { ...current.magmaWms, ...patch.magmaWms } : current.magmaWms,
      };
      if (!compact) saveLayersState(next);
      return next;
    });
  }

  // Keyboard shortcuts (T, H, I, R, D, O) for fast basemap switching
  useEffect(() => {
    if (compact) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toUpperCase();
      const matched = BASEMAPS.find((b) => b.shortcut === key);
      if (matched) update({ basemap: matched.id });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [compact]);

  function commitCurrentArea(instance: Leaflet.Map) {
    setActiveArea(toAreaBounds(instance));
    setAreaDirty(false);
  }

  function jumpTo(lat: number, lng: number, zoom = 13) {
    const instance = map.current;
    if (!instance) return;
    programmaticMove.current = true;
    try {
      instance.setView([lat, lng], zoom, { animate: false });
    } finally {
      programmaticMove.current = false;
    }
    commitCurrentArea(instance);
  }

  // Initialize Leaflet map with Canvas renderer
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    void import("leaflet")
      .then((L) => {
        if (cancelled || !container.current) return;
        lib.current = L;
        const renderer = L.canvas({ padding: 0.4 });
        canvas.current = renderer;
        const instance = L.map(container.current, {
          zoomControl: !compact,
          preferCanvas: true,
          renderer,
        }).setView(INITIAL_CENTER, INITIAL_ZOOM);
        map.current = instance;

        basemapGroup.current = L.layerGroup().addTo(instance);
        instance.on("click", (event) =>
          pick.current?.({ latitude: event.latlng.lat, longitude: event.latlng.lng })
        );
        instance.on("moveend", () => {
          if (programmaticMove.current) return;
          setAreaDirty(true);
        });

        vectorGroup.current = L.layerGroup().addTo(instance);
        markerGroup.current = L.layerGroup().addTo(instance);
        observer = new ResizeObserver(() => instance.invalidateSize());
        observer.observe(container.current);

        setActiveArea(toAreaBounds(instance));
        setReady(true);
      })
      .catch(() =>
        setError("Peta tidak dapat dimuat. Muat ulang halaman untuk mencoba kembali.")
      );
    return () => {
      cancelled = true;
      observer?.disconnect();
      terrainLayer.current?.remove();
      terrainLayer.current = null;
      wmsLayer.current?.remove();
      wmsLayer.current = null;
      map.current?.remove();
      map.current = null;
    };
  }, [compact]);

  // Auto-focus map bounds onto impacted villages, facilities, and blocked edges when in impactedOnly mode
  useEffect(() => {
    const L = lib.current;
    const instance = map.current;
    if (!ready || !L || !instance || !layers.impactedOnly || selectedId || point || onPick) return;
    if (prevImpactedOnly.current === null) {
      prevImpactedOnly.current = layers.impactedOnly;
      return;
    }
    if (prevImpactedOnly.current === layers.impactedOnly) return;
    prevImpactedOnly.current = layers.impactedOnly;
    const pts: [number, number][] = [];
    for (const v of impactedStats.villages) pts.push([v.latitude, v.longitude]);
    for (const f of impactedStats.facilities) pts.push([f.latitude, f.longitude]);
    if (data && analysis?.blocked.length) {
      const blockedSet = new Set(analysis.blocked);
      for (const e of data.edges) {
        if (blockedSet.has(e.id) && (!regionId || e.region_id === regionId) && e.geometry.coordinates.length) {
          const mid = e.geometry.coordinates[Math.floor(e.geometry.coordinates.length / 2)];
          pts.push([mid[1], mid[0]]);
        }
      }
    }
    if (data && layers.hazards) {
      for (const ip of data.impact_points ?? []) {
        pts.push([ip.latitude, ip.longitude], [ip.source_latitude, ip.source_longitude]);
      }
      for (const s of data.snapshots) {
        if (freshness(s, now).expired) continue;
        const p = s.payload_json as Record<string, unknown> | null;
        const items = Array.isArray(p?.data) ? p.data : [];
        if (s.endpoint_key === "ground_movement") {
          for (const gm of items as MagmaGroundMovementSnapshotPayload["data"]) {
            if (Number.isFinite(gm.latitude) && Number.isFinite(gm.longitude)) pts.push([gm.latitude, gm.longitude]);
          }
        }
      }
    }
    if (!pts.length) return;
    programmaticMove.current = true;
    try {
      const b = L.latLngBounds(pts);
      instance.fitBounds(b, { padding: [48, 48], maxZoom: 13, animate: false });
    } finally {
      programmaticMove.current = false;
    }
    commitCurrentArea(instance);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, layers.impactedOnly, mode, regionId, impactedStats.villages.length, impactedStats.facilities.length, impactedStats.blockedCount]);

  // On the reporting map, reveal the complete kecamatan context on first load.
  useEffect(() => {
    if (!showRegionPins || !ready || !data || !lib.current || !map.current || regionPinsFitted.current) return;
    const points: [number, number][] = [];
    for (const region of data.regions) {
      if (regionId && region.id !== regionId) continue;
      const villages = data.villages.filter((v) => v.region_id === region.id);
      if (!villages.length) continue;
      points.push([
        villages.reduce((sum, village) => sum + village.latitude, 0) / villages.length,
        villages.reduce((sum, village) => sum + village.longitude, 0) / villages.length,
      ]);
    }
    if (points.length < 2) return;
    regionPinsFitted.current = true;
    programmaticMove.current = true;
    map.current.fitBounds(points, { padding: [42, 42], maxZoom: 12, animate: false });
    programmaticMove.current = false;
    commitCurrentArea(map.current);
  }, [data, ready, regionId, showRegionPins]);

  // Recenter when region filter changes
  const prevRegion = useRef<number | undefined>(regionId);
  useEffect(() => {
    if (!ready || !data || prevRegion.current === regionId) return;
    prevRegion.current = regionId;
    if (!regionId) {
      jumpTo(INITIAL_CENTER[0], INITIAL_CENTER[1], INITIAL_ZOOM);
      return;
    }
    const region = data.regions.find((r) => r.id === regionId);
    const anchor = region ? REGION_START[region.code] : undefined;
    if (anchor) jumpTo(anchor[0], anchor[1], 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, regionId, data]);

  // Recenter when user selects a village or focuses a point
  useEffect(() => {
    const target = point ?? data?.villages.find((v) => v.id === selectedId);
    if (target && ready) {
      jumpTo(target.latitude, target.longitude, Math.max(map.current?.getZoom() ?? 13, 13));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId, point, data]);

  // Basemap switcher
  useEffect(() => {
    const L = lib.current;
    const group = basemapGroup.current;
    if (!ready || !L || !group) return;
    group.clearLayers();
    setError("");

    const spec = BASEMAPS.find((b) => b.id === layers.basemap) ?? BASEMAPS[BASEMAPS.length - 1];
    L.tileLayer(spec.url, {
      maxZoom: spec.maxZoom,
      ...(spec.maxNativeZoom ? { maxNativeZoom: spec.maxNativeZoom } : {}),
      attribution: spec.attribution,
      zIndex: 100,
    })
      .on("tileerror", () =>
        setError("Sebagian peta dasar tidak dapat dimuat. Periksa koneksi internet.")
      )
      .addTo(group);

    if (spec.overlayUrl) {
      L.tileLayer(spec.overlayUrl, {
        maxZoom: spec.maxZoom,
        ...(spec.maxNativeZoom ? { maxNativeZoom: spec.maxNativeZoom } : {}),
        attribution: spec.overlayAttribution ?? "",
        zIndex: 280,
      }).addTo(group);
    }
  }, [ready, layers.basemap]);

  // Real-time Terrain Shading DEM layer
  useEffect(() => {
    const L = lib.current;
    const instance = map.current;
    if (!ready || !L || !instance) return;

    if (!layers.terrain.enabled) {
      if (terrainLayer.current) {
        instance.removeLayer(terrainLayer.current);
        terrainLayer.current = null;
      }
      return;
    }

    if (!terrainLayer.current) {
      const layer = createTerrainShadingLayer(L, layers.terrain, (msg) => setError(msg));
      layer.addTo(instance);
      terrainLayer.current = layer;
    } else {
      terrainLayer.current.updateTerrainConfig(layers.terrain);
    }
  }, [ready, layers.terrain]);

  // Official MAGMA GeoServer WMS Overlay Layer (proxied via /api/magma/wms with WMS 1.1.1 + tiled=true)
  const activeWmsName = useRef<string>("");
  useEffect(() => {
    const L = lib.current;
    const instance = map.current;
    if (!ready || !L || !instance) return;

    if (!layers.magmaWms.enabled || !layers.magmaWms.layerName.trim()) {
      if (wmsLayer.current) {
        instance.removeLayer(wmsLayer.current);
        wmsLayer.current = null;
      }
      activeWmsName.current = "";
      setWmsError("");
      return;
    }

    const layerName = layers.magmaWms.layerName.trim();
    if (!wmsLayer.current || activeWmsName.current !== layerName) {
      if (wmsLayer.current) {
        instance.removeLayer(wmsLayer.current);
        wmsLayer.current = null;
      }
      setWmsError("");
      let failCount = 0;
      const wms = L.tileLayer.wms("/api/magma/wms", {
        layers: layerName,
        format: "image/png",
        transparent: true,
        version: "1.1.1",
        opacity: layers.magmaWms.opacity / 100,
        zIndex: 265,
        attribution: `WMS Geologi: ${SOURCE}`,
        // Extra GWC hint required by MAGMA WMS documentation
        ...({ tiled: true } as Record<string, unknown>),
      } as Leaflet.WMSOptions);

      wms.on("tileerror", () => {
        failCount++;
        if (failCount >= 2) {
          setWmsError(
            `Sebagian tile WMS (${layerName}) belum tersedia pada area/zoom ini atau nama layer belum terdaftar di GeoServer PVMBG.`
          );
        }
      });
      wms.on("tileload", () => {
        setWmsError("");
      });
      wms.addTo(instance);
      wmsLayer.current = wms;
      activeWmsName.current = layerName;
    } else {
      wmsLayer.current.setOpacity(layers.magmaWms.opacity / 100);
    }
  }, [ready, layers.magmaWms.enabled, layers.magmaWms.layerName, layers.magmaWms.opacity]);

  // Vector layer: in impactedOnly mode draws ONLY impacted & route roads (super lightweight!)
  useEffect(() => {
    const L = lib.current;
    const group = vectorGroup.current;
    const renderer = canvas.current;
    if (!ready || !L || !group || !renderer || !activeArea) return;
    group.clearLayers();
    if (!data) return;

    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const danger = color("--danger");
    const warning = color("--warning");
    const muted = color("--fg-muted");
    const accent = color("--select");
    const text = (value: string) => {
      const element = document.createElement("span");
      element.textContent = value;
      return element;
    };

    if (layers.boundaries) {
      for (const region of data.regions) {
        if (region.boundary && (!regionId || region.id === regionId)) {
          L.geoJSON(region.boundary, {
            style: { color: muted, weight: 1.5, dashArray: "5 5", fillOpacity: 0.03 },
          })
            .bindTooltip(text(region.name))
            .addTo(group);
        }
      }
    }

    if (layers.hazards) {
      for (const hazard of data.hazards) {
        if (!freshness(hazard, now).expired) {
          const isCheck = hazard.zone_kind === "CHECK_AREA";
          L.geoJSON(hazard.geometry, {
            style: {
              color: warning,
              weight: isCheck ? 1 : 1.5,
              dashArray: isCheck ? "6 6" : undefined,
              fillOpacity: isCheck ? (layers.opacity / 100) * 0.08 : (layers.opacity / 100) * 0.24,
            },
          })
            .bindTooltip(text(`Data resmi MAGMA · ${hazard.label ?? hazard.zone_kind}`))
            .addTo(group);
        }
      }

      // Draw downslope trajectory lines from MAGMA landslide point -> exact estimated road impact point
      for (const ip of data.impact_points ?? []) {
        L.polyline(
          [
            [ip.source_latitude, ip.source_longitude],
            [ip.latitude, ip.longitude],
          ],
          {
            color: danger,
            weight: 2.5,
            dashArray: "5 5",
            opacity: 0.9,
          }
        )
          .bindTooltip(
            text(
              `Jalur perkiraan luncuran → ${ip.edge_name ?? `Ruas #${ip.edge_id}`} (${ip.distance_m} m, skor ${Math.round(ip.score * 100)}%)`
            )
          )
          .addTo(group);
      }
    }

    const confirmed = new Set(analysis?.confirmed);
    const hazard = new Set(analysis?.hazard);
    const route = new Set(routeEdges);

    // Only draw normal unaffected roads when user explicitly disables "Fokus terdampak saja"
    if (layers.roads && !layers.impactedOnly) {
      const normalFeatures: GeoJSON.Feature[] = [];
      for (const edge of data.edges) {
        if (regionId && edge.region_id !== regionId) continue;
        if (
          confirmed.has(edge.id) ||
          (mode === "estimated" && hazard.has(edge.id)) ||
          route.has(edge.id)
        ) {
          continue;
        }
        if (!edgeInArea(edge, activeArea)) continue;
        normalFeatures.push({ type: "Feature", geometry: edge.geometry, properties: {} });
      }
      if (normalFeatures.length) {
        L.geoJSON(
          { type: "FeatureCollection", features: normalFeatures } as GeoJSON.FeatureCollection,
          {
            interactive: false,
            style: { color: muted, weight: 1.2, opacity: (layers.opacity / 100) * 0.32 },
          }
        ).addTo(group);
      }
    }

    // Always draw impacted roads (CONFIRMED_CUT, POTENTIALLY_IMPACTED) and selected/logistics routes
    for (const edge of data.edges) {
      const cut = confirmed.has(edge.id);
      const potential = mode === "estimated" && hazard.has(edge.id);
      const chosen = route.has(edge.id);
      if (!cut && !potential && !chosen) continue;
      if (!layers.roads && !chosen) continue;
      if (!chosen && regionId && edge.region_id !== regionId) continue;
      if (!chosen && !layers.impactedOnly && !edgeInArea(edge, activeArea)) continue;
      L.geoJSON(edge.geometry, {
        style: {
          color: chosen ? accent : cut ? danger : warning,
          weight: chosen ? 6 : cut ? 5 : 4,
          opacity: chosen ? 1 : layers.opacity / 100,
          dashArray: !chosen && potential && !cut ? "7 7" : undefined,
        },
      })
        .bindTooltip(
          text(
            `${edge.name ?? `Ruas ${edge.id}`} · ${
              cut
                ? "Terkonfirmasi putus"
                : potential
                  ? "Berpotensi terdampak (perkiraan)"
                  : "Rute terpilih"
            }`
          )
        )
        .addTo(group);
    }
  }, [
    ready,
    activeArea,
    data,
    analysis,
    layers.impactedOnly,
    layers.boundaries,
    layers.hazards,
    layers.roads,
    layers.opacity,
    mode,
    routeEdges,
    regionId,
    theme,
    now,
  ]);

  // Marker layer: in impactedOnly mode renders ONLY impacted villages & impacted hospitals/facilities!
  useEffect(() => {
    const L = lib.current;
    const instance = map.current;
    const group = markerGroup.current;
    const renderer = canvas.current;
    if (!ready || !L || !instance || !group || !renderer || !activeArea) return;
    group.clearLayers();
    if (!data) return;

    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();
    const danger = color("--danger");
    const warning = color("--warning");
    const success = color("--success");
    const muted = color("--fg-muted");
    const surface = color("--surface");
    const fg = color("--fg");
    const accent = color("--select");

    const text = (value: string) => {
      const element = document.createElement("span");
      element.textContent = value;
      return element;
    };

    const clusterMode = !layers.impactedOnly && activeArea.zoom < CLUSTER_ZOOM_LIMIT;

    if (showRegionPins) {
      for (const region of data.regions) {
        if (regionId && region.id !== regionId) continue;
        const villages = data.villages.filter((v) => v.region_id === region.id);
        if (!villages.length) continue;
        const lat = villages.reduce((sum, village) => sum + village.latitude, 0) / villages.length;
        const lng = villages.reduce((sum, village) => sum + village.longitude, 0) / villages.length;
        const marker = document.createElement("span");
        marker.className = "kecamatan-marker";
        marker.textContent = region.name;
        L.marker([lat, lng], {
          icon: L.divIcon({ html: marker, className: "", iconSize: [132, 28], iconAnchor: [66, 14] }),
          title: `Kecamatan ${region.name}`,
          zIndexOffset: 400,
        })
          .on("click", () => jumpTo(lat, lng, Math.max(activeArea.zoom, 13)))
          .addTo(group);
      }
    }

    // 1. Hospitals & Vital Facilities
    if (layers.facilities) {
      const visibleFacilities = data.facilities.filter((f) => {
        if (!f.is_active) return false;
        if (regionId && f.region_id !== regionId) return false;
        if (layers.impactedOnly) return impactedFacilityIds.has(f.id);
        return pointInArea(f.latitude, f.longitude, activeArea);
      });
      setShownFacilities(visibleFacilities.length);

      if (clusterMode) {
        const buckets = new Map<
          string,
          { items: typeof visibleFacilities; lat: number; lng: number }
        >();
        for (const f of visibleFacilities) {
          const pt = instance.latLngToContainerPoint([f.latitude, f.longitude]);
          const key = `${Math.floor(pt.x / FACILITY_CELL_PX)}:${Math.floor(pt.y / FACILITY_CELL_PX)}`;
          const b = buckets.get(key);
          if (b) {
            b.items.push(f);
            b.lat += f.latitude;
            b.lng += f.longitude;
          } else {
            buckets.set(key, { items: [f], lat: f.latitude, lng: f.longitude });
          }
        }
        for (const b of buckets.values()) {
          if (b.items.length === 1) {
            const f = b.items[0];
            L.circleMarker([f.latitude, f.longitude], {
              renderer,
              radius: 5.5,
              color: fg,
              weight: 2,
              fillColor: surface,
              fillOpacity: 1,
            })
              .bindTooltip(text(`${FACILITY_LABEL[f.type]} · ${f.name}`))
              .addTo(group);
          } else {
            const lat = b.lat / b.items.length;
            const lng = b.lng / b.items.length;
            const badge = document.createElement("span");
            badge.className = "cluster-marker facility";
            badge.textContent = `${b.items.length}F`;
            L.marker([lat, lng], {
              icon: L.divIcon({ html: badge, className: "", iconSize: [32, 30] }),
              title: `${b.items.length} fasilitas vital (klik untuk perbesar)`,
            })
              .on("click", () => jumpTo(lat, lng, Math.min(activeArea.zoom + 2, 14)))
              .bindTooltip(text(`${b.items.length} fasilitas vital · klik untuk perbesar`))
              .addTo(group);
          }
        }
      } else {
        for (const facility of visibleFacilities) {
          const marker = document.createElement("span");
          marker.className = "facility-marker";
          marker.textContent =
            facility.type === "HOSPITAL" ? "H" : facility.type === "PUSKESMAS" ? "+" : "P";
          const suffix = impactedFacilityIds.has(facility.id) ? " · Terdampak / rujukan area terdampak" : "";
          L.marker([facility.latitude, facility.longitude], {
            icon: L.divIcon({ html: marker, className: "", iconSize: [26, 26] }),
            title: facility.name,
            zIndexOffset: 200,
          })
            .bindTooltip(text(`${FACILITY_LABEL[facility.type]} · ${facility.name}${suffix}`))
            .addTo(group);
        }
      }
    } else {
      setShownFacilities(0);
    }

    // 2. Villages / Areas
    if (layers.villages) {
      const visibleVillages = data.villages.filter((v) => {
        if (v.id === selectedId) return true;
        if (regionId && v.region_id !== regionId) return false;
        const st = statusById.get(v.id);
        if (layers.impactedOnly) return st === "ISOLATED" || st === "DETOUR";
        return pointInArea(v.latitude, v.longitude, activeArea);
      });
      setShownVillages(visibleVillages.length);

      const priority: typeof visibleVillages = [];
      const routine: typeof visibleVillages = [];
      for (const v of visibleVillages) {
        const st = statusById.get(v.id);
        if (v.id === selectedId || st === "ISOLATED" || st === "DETOUR") {
          priority.push(v);
        } else {
          routine.push(v);
        }
      }

      if (showRegionPins) {
        for (const village of visibleVillages) {
          const marker = document.createElement("span");
          marker.className = "desa-marker";
          marker.textContent = village.name;
          L.marker([village.latitude, village.longitude], {
            icon: L.divIcon({ html: marker, className: "", iconSize: [112, 24], iconAnchor: [56, 12] }),
            title: `Desa ${village.name}`,
            zIndexOffset: 300,
          })
            .on("click", () => select.current?.(village.id))
            .addTo(group);
        }
      } else if (clusterMode && routine.length) {
        const buckets = new Map<
          string,
          { items: typeof routine; lat: number; lng: number; normalCount: number }
        >();
        for (const v of routine) {
          const pt = instance.latLngToContainerPoint([v.latitude, v.longitude]);
          const key = `${Math.floor(pt.x / VILLAGE_CELL_PX)}:${Math.floor(pt.y / VILLAGE_CELL_PX)}`;
          const isNormal = statusById.get(v.id) === "NORMAL";
          const b = buckets.get(key);
          if (b) {
            b.items.push(v);
            b.lat += v.latitude;
            b.lng += v.longitude;
            if (isNormal) b.normalCount++;
          } else {
            buckets.set(key, {
              items: [v],
              lat: v.latitude,
              lng: v.longitude,
              normalCount: isNormal ? 1 : 0,
            });
          }
        }
        for (const b of buckets.values()) {
          if (b.items.length === 1) {
            const v = b.items[0];
            const st = statusById.get(v.id);
            const title = `${v.name} · ${st ? STATUS_LABEL[st] : "Perhitungan belum tersedia"}${
              mode === "estimated" ? " (perkiraan)" : ""
            }`;
            L.circleMarker([v.latitude, v.longitude], {
              renderer,
              radius: 6,
              color: surface,
              weight: 1.5,
              fillColor: st === "NORMAL" ? success : muted,
              fillOpacity: 0.92,
            })
              .on("click", () => select.current?.(v.id))
              .bindTooltip(text(title))
              .addTo(group);
          } else {
            const lat = b.lat / b.items.length;
            const lng = b.lng / b.items.length;
            const badge = document.createElement("span");
            badge.className = `cluster-marker${b.normalCount === 0 ? " unknown" : ""}`;
            badge.textContent = String(b.items.length);
            L.marker([lat, lng], {
              icon: L.divIcon({ html: badge, className: "", iconSize: [34, 30] }),
              title: `${b.items.length} desa (klik untuk perbesar)`,
            })
              .on("click", () => jumpTo(lat, lng, Math.min(activeArea.zoom + 2, 13)))
              .bindTooltip(text(`${b.items.length} desa · klik untuk perbesar`))
              .addTo(group);
          }
        }
      } else if (routine.length) {
        const radius = activeArea.zoom >= 14 ? 7.5 : 6.5;
        for (const v of routine) {
          const st = statusById.get(v.id);
          const title = `${v.name} · ${st ? STATUS_LABEL[st] : "Perhitungan belum tersedia"}${
            mode === "estimated" ? " (perkiraan)" : ""
          }`;
          L.circleMarker([v.latitude, v.longitude], {
            renderer,
            radius,
            color: surface,
            weight: 1.5,
            fillColor: st === "NORMAL" ? success : muted,
            fillOpacity: 0.92,
          })
            .on("click", () => select.current?.(v.id))
            .bindTooltip(text(title))
            .addTo(group);
        }
      }

      for (const village of priority) {
        const status = statusById.get(village.id);
        const element = document.createElement("span");
        element.className = "village-marker";
        element.textContent =
          status === "ISOLATED" ? "×" : status === "DETOUR" ? "~" : status === "NORMAL" ? "○" : "?";
        element.style.background =
          status === "ISOLATED"
            ? danger
            : status === "DETOUR"
              ? warning
              : status === "NORMAL"
                ? success
                : muted;
        if (selectedId === village.id) element.classList.add("selected");
        const title = `${village.name} · ${
          status ? STATUS_LABEL[status] : "Perhitungan belum tersedia"
        }${mode === "estimated" ? " (perkiraan)" : ""}`;
        L.marker([village.latitude, village.longitude], {
          icon: L.divIcon({ html: element, className: "", iconSize: [26, 26] }),
          title,
          keyboard: true,
          zIndexOffset: selectedId === village.id ? 600 : 300,
        })
          .on("click", () => select.current?.(village.id))
          .bindTooltip(text(title))
          .addTo(group);
      }
    } else {
      setShownVillages(0);
    }

    // 3. MAGMA pinpoint markers (Longsor / Gerakan Tanah, Gunung Api, Episentrum Gempa)
    if (layers.hazards) {
      const popupBox = (title: string, subtitle: string, body: string) => {
        const wrap = document.createElement("div");
        wrap.style.maxWidth = "260px";
        wrap.style.fontSize = "12px";
        wrap.style.lineHeight = "1.45";
        const h = document.createElement("strong");
        h.textContent = title;
        const sub = document.createElement("div");
        sub.style.opacity = "0.75";
        sub.style.marginTop = "2px";
        sub.textContent = subtitle;
        const p = document.createElement("p");
        p.style.margin = "6px 0 0";
        p.textContent = body;
        wrap.append(h, sub, p);
        return wrap;
      };

      for (const snap of data.snapshots) {
        if (freshness(snap, now).expired) continue;
        const raw = snap.payload_json as Record<string, unknown> | null;
        if (!raw || !Array.isArray(raw.data)) continue;

        if (snap.endpoint_key === "ground_movement") {
          for (const gm of raw.data as MagmaGroundMovementSnapshotPayload["data"]) {
            if (!Number.isFinite(gm.latitude) || !Number.isFinite(gm.longitude)) continue;
            const pin = document.createElement("span");
            pin.className = "hazard-pin";
            const glyph = document.createElement("span");
            glyph.textContent = "▲";
            pin.appendChild(glyph);
            const loc =
              [gm.kelurahan, gm.kecamatan ? `Kec. ${gm.kecamatan}` : null, gm.kabupaten_kota]
                .filter(Boolean)
                .join(", ") || gm.judul;
            L.marker([gm.latitude, gm.longitude], {
              icon: L.divIcon({ html: pin, className: "", iconSize: [28, 28], iconAnchor: [14, 28] }),
              title: `Longsor / Gerakan Tanah · ${loc}`,
              zIndexOffset: 450,
            })
              .bindTooltip(text(`Titik Gerakan Tanah (${SOURCE}) · ${loc}`))
              .bindPopup(
                popupBox(
                  gm.judul,
                  `${loc} · ${gm.local_datetime} ${gm.time_zone}`,
                  stripHtml(gm.rekomendasi || gm.deskripsi || "Masih dalam evaluasi tim lapangan PVMBG.")
                )
              )
              .addTo(group);
          }
        } else if (snap.endpoint_key === "volcano_status") {
          for (const vol of raw.data as MagmaVolcanoSnapshotPayload["data"]) {
            const lat = vol.gunung_api?.koordinat?.latitude;
            const lon = vol.gunung_api?.koordinat?.longitude;
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            // Focus on volcanoes near the Cisarua corridor bounding box
            if (lat < -7.45 || lat > -6.55 || lon < 107.1 || lon > 108.05) continue;
            const pin = document.createElement("span");
            pin.className = "hazard-pin volcano";
            const glyph = document.createElement("span");
            glyph.textContent = "V";
            pin.appendChild(glyph);
            const levelText =
              VOLCANO_LEVEL_LABEL[vol.gunung_api.status] ?? `Level ${vol.gunung_api.status}`;
            L.marker([lat, lon], {
              icon: L.divIcon({ html: pin, className: "", iconSize: [28, 28], iconAnchor: [14, 28] }),
              title: `${vol.gunung_api.nama} · ${levelText}`,
              zIndexOffset: 430,
            })
              .bindTooltip(text(`Gunung Api (${SOURCE}) · ${vol.gunung_api.nama} · ${levelText}`))
              .bindPopup(
                popupBox(
                  `${vol.gunung_api.nama} (${vol.gunung_api.code})`,
                  `${levelText} · ${vol.gunung_api.elevation} mdpl · VAR #${vol.laporan_terakhir.noticenumber}`,
                  stripHtml(vol.laporan_terakhir.rekomendasi || vol.laporan_terakhir.visual?.deskripsi)
                )
              )
              .addTo(group);
          }
        } else if (snap.endpoint_key === "earthquake") {
          for (const eq of raw.data as MagmaEarthquakeSnapshotPayload["data"]) {
            if (!Number.isFinite(eq.latitude) || !Number.isFinite(eq.longitude)) continue;
            if (eq.latitude < -7.45 || eq.latitude > -6.55 || eq.longitude < 107.1 || eq.longitude > 108.05) {
              continue;
            }
            const pin = document.createElement("span");
            pin.className = "hazard-pin earthquake";
            const glyph = document.createElement("span");
            glyph.textContent = `M${eq.magnitude}`;
            glyph.style.fontSize = "9px";
            pin.appendChild(glyph);
            const eqLoc = eq.kota_terdekat ?? eq.lokasi ?? "Indonesia";
            L.marker([eq.latitude, eq.longitude], {
              icon: L.divIcon({ html: pin, className: "", iconSize: [28, 28], iconAnchor: [14, 14] }),
              title: `Gempa M ${eq.magnitude} · ${eqLoc}`,
              zIndexOffset: 410,
            })
              .bindTooltip(text(`Gempa Bumi (${SOURCE}) · M ${eq.magnitude} · ${eqLoc}`))
              .bindPopup(
                popupBox(
                  eq.judul,
                  `M ${eq.magnitude} · Kedalaman ${eq.kedalaman} km · ${eq.local_datetime} ${eq.time_zone}`,
                  stripHtml(eq.rekomendasi || eq.deskripsi)
                )
              )
              .addTo(group);
          }
        }
      }

      // Exact DEM-estimated 1-point road impact pins (Perkiraan titik jalan berpotensi tertutup)
      for (const ip of data.impact_points ?? []) {
        const pin = document.createElement("span");
        pin.className = "road-impact-pin";
        pin.textContent = "!";
        const roadTitle = ip.edge_name ?? `Ruas #${ip.edge_id}`;
        const pct = Math.round(ip.score * 100);
        const mech =
          ip.mechanism === "ROADBED_UNDERCUT"
            ? "Gerusan / ambles badan jalan"
            : "Luncuran material menuruni lereng";
        const detailLines = [
          `Skor perkiraan: ${pct}% (${mech})`,
          `Jarak dari titik longsor: ${ip.distance_m} m`,
          ip.dem_available && ip.source_elevation_m !== null && ip.road_elevation_m !== null
            ? `Elevasi DEM: ${ip.source_elevation_m} mdpl → ${ip.road_elevation_m} mdpl (Δz ${ip.delta_z_m} m)`
            : "Elevasi DEM: tidak tersedia saat perhitungan",
          ip.slope_deg !== null
            ? `Kemiringan lereng: ${ip.slope_deg}° · Searah lereng: ${Math.round((ip.aspect_alignment ?? 0) * 100)}%`
            : "",
          `Eksposur vegetasi/koridor: ${Math.round(ip.vegetation_risk * 100)}% (estimasi koridor) · Kerentanan MAGMA: ${ip.magma_susceptibility}`,
          "Status: Perkiraan — menunggu verifikasi relawan lapangan.",
        ]
          .filter(Boolean)
          .join("\n");

        const wrap = document.createElement("div");
        wrap.style.maxWidth = "270px";
        wrap.style.fontSize = "12px";
        wrap.style.lineHeight = "1.5";
        const h = document.createElement("strong");
        h.textContent = `Perkiraan Titik Jalan Tertutup · ${roadTitle}`;
        const pre = document.createElement("div");
        pre.style.whiteSpace = "pre-line";
        pre.style.marginTop = "6px";
        pre.textContent = detailLines;
        wrap.append(h, pre);

        L.marker([ip.latitude, ip.longitude], {
          icon: L.divIcon({ html: pin, className: "", iconSize: [28, 28], iconAnchor: [14, 14] }),
          title: `Perkiraan titik jalan tertutup: ${roadTitle} (${pct}%)`,
          zIndexOffset: 520,
        })
          .bindTooltip(text(`! Perkiraan jalan tertutup: ${roadTitle} · skor ${pct}% (${ip.distance_m} m)`))
          .bindPopup(wrap)
          .addTo(group);
      }
    }

    if (point) {
      L.circleMarker([point.latitude, point.longitude], {
        renderer,
        radius: 8,
        color: surface,
        weight: 2.5,
        fillColor: accent,
        fillOpacity: 1,
      }).addTo(group);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ready,
    activeArea,
    data,
    statusById,
    impactedFacilityIds,
    layers.impactedOnly,
    layers.villages,
    layers.facilities,
    layers.hazards,
    selectedId,
    regionId,
    point,
    mode,
    theme,
    now,
    showRegionPins,
  ]);

  function locate() {
    if (!navigator.geolocation) {
      setError("Lokasi perangkat tidak didukung.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const p = { latitude: result.coords.latitude, longitude: result.coords.longitude };
        jumpTo(p.latitude, p.longitude, 14);
        pick.current?.(p);
        setError("");
      },
      () => setError("Lokasi tidak dapat diakses. Pilih titik di peta atau isi koordinat."),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  // Recalculate Leaflet viewport when toggling full-viewport mode + Escape to exit
  useEffect(() => {
    const syncSize = () => {
      map.current?.invalidateSize({ animate: false });
    };
    const raf = requestAnimationFrame(syncSize);
    const timer = window.setTimeout(syncSize, 180);

    if (!fullscreen) {
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (panel) setPanel(false);
        else if (legendOpen) setLegendOpen(false);
        else setFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [fullscreen, panel, legendOpen]);

  const showEmptyImpactedPill =
    ready && !onPick && !selectedId && layers.impactedOnly && analysis?.available && !impactedStats.hasAny;

  const legendContent = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="font-medium text-fg tabular-nums">
        {layers.impactedOnly
          ? `Fokus terdampak: ${shownVillages} area · ${shownFacilities} RS/fasilitas`
          : `Area ini: ${shownVillages} desa · ${shownFacilities} fasilitas`}
      </span>
      {layers.villages && (
        <>
          <span>× Terisolasi</span>
          <span>~ Terbatas</span>
          {!layers.impactedOnly && (
            <>
              <span>○ Normal</span>
              <span>? Tidak terhitung</span>
            </>
          )}
        </>
      )}
      {layers.facilities && <span>H RSUD · + Puskesmas · P Posko</span>}
      {layers.hazards && <span>▲ Titik Longsor · ! Perkiraan Jalan Tertutup · V Gunung Api</span>}
      {layers.terrain.enabled && (
        <span className="font-medium text-fg">
          Terrain:{" "}
          {layers.terrain.mode === "hillshade"
            ? `Hillshade ${layers.terrain.azimuth}°`
            : layers.terrain.mode === "slope"
              ? `Lereng ≥${layers.terrain.minSlopeDeg}°`
              : "Elevasi"}
        </span>
      )}
      {layers.magmaWms.enabled && (
        <span className="font-medium text-fg">
          WMS MAGMA: {layers.magmaWms.layerName}
        </span>
      )}
      {mode === "estimated" && <strong>Perkiraan</strong>}
    </div>
  );

  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-[1400] h-dvh w-screen overflow-hidden rounded-none bg-subtle"
          : compact
            ? "relative isolate h-full min-h-0 overflow-hidden rounded-[18px] bg-subtle"
            : "relative isolate h-full min-h-[360px] overflow-hidden rounded-[18px] bg-subtle sm:min-h-[460px]"
      }
    >
      <div ref={container} className="absolute inset-0 z-0" aria-label="Peta akses Koridor Cisarua" />

      {/* Calm status pill when focused mode has 0 impacted areas (e.g. confirmed mode with no verified reports yet) */}
      <AnimatePresence>
        {!compact && showEmptyImpactedPill && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.1 : 0.2 }}
            className={`pointer-events-none absolute inset-x-0 z-[500] flex justify-center px-3 sm:top-3 sm:px-20 ${
              fullscreen ? "top-[max(3.5rem,calc(env(safe-area-inset-top)+3rem))]" : "top-14"
            }`}
          >
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-[18px] bg-surface/95 px-3.5 py-2 text-center text-xs text-fg shadow-[var(--shadow-overlay)] backdrop-blur-md sm:rounded-full sm:text-left">
              <ShieldAlert size={15} className="shrink-0 text-fg-muted" />
              <span>
                Belum ada area atau RS terdampak ({mode === "confirmed" ? "Terkonfirmasi" : "Perkiraan"}).
              </span>
              {mode === "confirmed" && (analysis?.hazard.length ?? 0) > 0 && (
                <Button size="xs" variant="primary" onClick={() => setMode("estimated")}>
                  Lihat Perkiraan
                </Button>
              )}
              <Button
                size="xs"
                variant="secondary"
                leadingIcon={<Eye size={13} />}
                onClick={() => update({ impactedOnly: false })}
              >
                Tampilkan semua
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Google Maps–style "Tunjukkan area sini" when browsing all points (impactedOnly = false) */}
      <AnimatePresence>
        {!compact && !layers.impactedOnly && areaDirty && ready && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
            transition={reduce ? { duration: 0.1 } : { type: "spring", stiffness: 460, damping: 32 }}
            className={`pointer-events-none absolute inset-x-0 z-[500] flex justify-center px-3 sm:top-3 sm:px-20 ${
              fullscreen ? "top-[max(3.5rem,calc(env(safe-area-inset-top)+3rem))]" : "top-14"
            }`}
          >
            <div className="pointer-events-auto">
              <Button
                variant="secondary"
                size="md"
                leadingIcon={<Search size={15} />}
                onClick={() => map.current && commitCurrentArea(map.current)}
                className="shadow-[var(--shadow-overlay)]"
              >
                Tunjukkan area sini
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top-right map controls: compact icon pills on mobile, full labels on desktop */}
      {!compact && <div
        className={`absolute right-2.5 z-[500] flex items-center gap-1.5 sm:right-3 sm:top-3 sm:gap-2 ${
          fullscreen ? "top-[max(0.75rem,env(safe-area-inset-top))]" : "top-2.5"
        }`}
      >
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-label={fullscreen ? "Kecilkan peta" : "Perbesar peta layar penuh"}
          title={fullscreen ? "Kecilkan peta" : "Perbesar peta layar penuh"}
          className="grid size-9 place-items-center rounded-full bg-surface/92 text-fg shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-md transition hover:bg-surface active:scale-95 sm:size-10"
        >
          {fullscreen ? <Minimize2 size={16} strokeWidth={1.75} /> : <Maximize2 size={16} strokeWidth={1.75} />}
        </button>

        <button
          type="button"
          onClick={locate}
          aria-label="Lokasi saya"
          title="Lokasi saya"
          className="grid size-9 place-items-center rounded-full bg-surface/92 text-fg shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-md transition hover:bg-surface active:scale-95 sm:size-10"
        >
          <LocateFixed size={16} strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => {
            setLegendOpen(false);
            setPanel((v) => !v);
          }}
          aria-label={panel ? "Tutup pengaturan layer" : "Buka pengaturan layer"}
          aria-expanded={panel}
          title="Layer peta"
          className={`relative flex h-9 w-9 items-center justify-center gap-1.5 rounded-full shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-md transition active:scale-95 sm:h-10 sm:w-auto sm:px-3.5 ${
            panel
              ? "bg-[var(--fg)] text-[var(--surface)]"
              : "bg-surface/92 text-fg hover:bg-surface"
          }`}
        >
          <Layers size={16} strokeWidth={1.75} />
          <span className="hidden text-sm font-medium sm:inline">Layer</span>
          {(layers.terrain.enabled || layers.magmaWms.enabled) && !panel && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[var(--select)] sm:static sm:size-1.5"
            />
          )}
        </button>
      </div>}

      {!compact && panel && (
        <MapLayersPanel
          layers={layers}
          onChange={update}
          onClose={() => setPanel(false)}
          hasHazards={Boolean(data?.hazards.some((h) => !freshness(h, now).expired))}
          hasBoundaries={Boolean(data?.regions.some((r) => r.boundary))}
          hazardStale={Boolean(
            data?.snapshots
              .filter((s) => s.endpoint_key !== "earthquake")
              .some((s) => freshness(s, now).stale)
          )}
          wmsError={wmsError}
        />
      )}

      {/* Mobile collapsible legend (compact pill by default -> expands smoothly on tap) */}
      {!compact && <div
        className={`absolute left-2.5 z-[450] sm:hidden ${
          fullscreen ? "bottom-[max(1.75rem,calc(env(safe-area-inset-bottom)+1.25rem))]" : "bottom-6"
        }`}
      >
        {onPick ? (
          <div className="flex items-center gap-1.5 rounded-full bg-surface/92 px-3 py-1.5 text-[11px] font-medium text-fg shadow-[var(--shadow-card)] ring-1 ring-[var(--border-soft)] backdrop-blur-md">
            <MapPin size={13} />
            <span>Ketuk peta untuk pilih titik</span>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <AnimatePresence>
              {legendOpen && (
                <motion.div
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.95 }}
                  transition={reduce ? { duration: 0.1 } : { type: "spring", stiffness: 460, damping: 32 }}
                  style={{ transformOrigin: "bottom left" }}
                  className="w-[min(calc(100vw-20px),320px)] rounded-[16px] bg-surface/95 p-3 text-[11px] leading-relaxed text-fg-muted shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-xl"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--border-soft)] pb-1.5">
                    <span className="text-xs font-semibold text-fg">Legenda peta</span>
                    <button
                      type="button"
                      aria-label="Tutup legenda peta"
                      onClick={() => setLegendOpen(false)}
                      className="grid size-6 place-items-center rounded-full text-fg-muted hover:bg-subtle hover:text-fg"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  {legendContent}
                  {error && (
                    <p role="status" className="mt-2 text-warning-text">
                      {error}
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {error && !legendOpen && (
              <p
                role="status"
                className="max-w-[calc(100vw-24px)] rounded-[12px] bg-surface/95 px-2.5 py-1.5 text-[11px] text-warning-text shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-md"
              >
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setPanel(false);
                setLegendOpen((v) => !v);
              }}
              aria-label={legendOpen ? "Tutup legenda peta" : "Buka legenda peta"}
              aria-expanded={legendOpen}
              title="Legenda peta"
              className={`grid size-9 place-items-center rounded-full shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)] backdrop-blur-md transition active:scale-95 ${
                legendOpen
                  ? "bg-[var(--fg)] text-[var(--surface)]"
                  : "bg-surface/92 text-fg hover:bg-surface"
              }`}
            >
              {legendOpen ? <X size={15} strokeWidth={1.75} /> : <Info size={16} strokeWidth={1.75} />}
            </button>
          </div>
        )}
      </div>}

      {/* Desktop / tablet legend bar */}
      {!compact && <div className="absolute bottom-7 left-3 z-[400] hidden max-w-[calc(100%-24px)] rounded-[12px] bg-surface/92 p-3 text-xs shadow-[var(--shadow-card)] backdrop-blur-md sm:block">
        {onPick ? (
          <p className="flex items-center gap-2">
            <MapPin size={14} />
            Klik peta untuk memilih lokasi
          </p>
        ) : (
          legendContent
        )}
        {error && (
          <p role="status" className="mt-1 max-w-sm text-warning-text">
            {error}
          </p>
        )}
      </div>}
      {compact && error && (
        <p role="status" className="absolute bottom-2 left-2 right-2 z-[400] rounded-lg bg-surface/95 px-3 py-2 text-xs text-warning-text shadow-[var(--shadow-card)] sm:right-auto">
          Peta dasar belum dapat dimuat.
        </p>
      )}
    </div>
  );
}
