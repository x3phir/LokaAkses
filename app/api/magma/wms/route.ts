import { NextResponse } from "next/server";
import { getMagmaConfig } from "@/lib/magma-sync-core";

export const runtime = "nodejs";

const LAYER_PATTERN = /^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+$/;
const TILE_CACHE_MAX = 320;
const TILE_TTL_MS = 3_600_000; // 1 hour cache matching MAGMA WMS documentation

type CachedWmsTile = {
  body: Uint8Array;
  contentType: string;
  fetchedAt: number;
};

type GlobalWmsHolder = {
  __lokaaksesWmsCache?: Map<string, CachedWmsTile>;
  __lokaaksesWmsWorkspaces?: { workspaces: string[]; layers: string[]; fetchedAt: number } | null;
};

const holder = globalThis as unknown as GlobalWmsHolder;
const tileCache = (holder.__lokaaksesWmsCache ??= new Map());

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams;
  const cfg = getMagmaConfig();

  // Mode 1: Catalog check (`?mode=catalog`) -> proxies `/api/public/geohazard/map-layer/layers`
  if (q.get("mode") === "catalog") {
    const cached = holder.__lokaaksesWmsWorkspaces;
    if (cached && Date.now() - cached.fetchedAt < TILE_TTL_MS) {
      return NextResponse.json(
        {
          workspaces: cached.workspaces,
          layers: cached.layers,
          fetched_at: new Date(cached.fetchedAt).toISOString(),
          cached: true,
        },
        { headers: { "Cache-Control": "public, max-age=1800" } }
      );
    }

    try {
      const res = await fetch(`${cfg.baseUrl}/api/public/geohazard/map-layer/layers`, {
        headers: {
          Accept: "application/json",
          "User-Agent": "LokaAkses/1.0 (+wms-catalog)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return NextResponse.json(
          { error: `Katalog workspace WMS MAGMA belum merespons (HTTP ${res.status}).` },
          { status: 502 }
        );
      }
      const raw = (await res.json()) as {
        data?: { workspaces?: unknown; layers?: unknown };
      };
      const workspaces = Array.isArray(raw.data?.workspaces)
        ? raw.data!.workspaces.filter((w): w is string => typeof w === "string")
        : [];
      const layers = Array.isArray(raw.data?.layers)
        ? raw.data!.layers.filter((l): l is string => typeof l === "string")
        : [];
      const now = Date.now();
      holder.__lokaaksesWmsWorkspaces = { workspaces, layers, fetchedAt: now };
      return NextResponse.json(
        {
          workspaces,
          layers,
          fetched_at: new Date(now).toISOString(),
          cached: false,
        },
        { headers: { "Cache-Control": "public, max-age=1800" } }
      );
    } catch {
      return NextResponse.json(
        { error: "Tidak dapat menghubungi katalog WMS MAGMA." },
        { status: 502 }
      );
    }
  }

  // Mode 2: GeoServer WMS passthrough (`GetMap` / `GetLegendGraphic`)
  const reqKind = (q.get("request") || q.get("REQUEST") || "GetMap").trim();
  if (reqKind !== "GetMap" && reqKind !== "GetLegendGraphic") {
    return NextResponse.json({ error: "Operasi WMS tidak didukung." }, { status: 400 });
  }

  const layerParam = (
    q.get("layers") ||
    q.get("LAYERS") ||
    q.get("layer") ||
    q.get("LAYER") ||
    ""
  ).trim();
  if (!LAYER_PATTERN.test(layerParam)) {
    return NextResponse.json(
      { error: "Format nama layer WMS harus workspace:nama_layer." },
      { status: 400 }
    );
  }

  const upstream = new URL(`${cfg.baseUrl}/api/public/geohazard/map-layer/wms`);
  if (reqKind === "GetLegendGraphic") {
    upstream.searchParams.set("service", "WMS");
    upstream.searchParams.set("request", "GetLegendGraphic");
    upstream.searchParams.set("version", "1.1.1");
    upstream.searchParams.set("format", "image/png");
    upstream.searchParams.set("layer", layerParam);
  } else {
    const bbox = (q.get("bbox") || q.get("BBOX") || "").trim();
    const srs = (q.get("srs") || q.get("SRS") || "EPSG:3857").trim();
    const width = (q.get("width") || q.get("WIDTH") || "256").trim();
    const height = (q.get("height") || q.get("HEIGHT") || "256").trim();
    if (!bbox) {
      return NextResponse.json({ error: "Parameter bbox wajib disertakan." }, { status: 400 });
    }
    upstream.searchParams.set("service", "WMS");
    upstream.searchParams.set("request", "GetMap");
    upstream.searchParams.set("layers", layerParam);
    upstream.searchParams.set("styles", (q.get("styles") || q.get("STYLES") || "").trim());
    upstream.searchParams.set("format", "image/png");
    upstream.searchParams.set("transparent", "true");
    upstream.searchParams.set("version", "1.1.1");
    upstream.searchParams.set("tiled", "true");
    upstream.searchParams.set("width", width);
    upstream.searchParams.set("height", height);
    upstream.searchParams.set("srs", srs);
    upstream.searchParams.set("bbox", bbox);
  }

  const cacheKey = upstream.searchParams.toString();
  const hit = tileCache.get(cacheKey);
  if (hit && Date.now() - hit.fetchedAt < TILE_TTL_MS) {
    return new NextResponse(Buffer.from(hit.body), {
      status: 200,
      headers: {
        "Content-Type": hit.contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  try {
    const res = await fetch(upstream.toString(), {
      headers: {
        Accept: "image/png,image/*;q=0.9,*/*;q=0.5",
        "User-Agent": "LokaAkses/1.0 (+wms-proxy)",
      },
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      return new NextResponse(null, {
        status: res.status === 404 ? 404 : res.status === 429 ? 429 : 502,
      });
    }

    const contentType = res.headers.get("content-type") || "image/png";
    if (!contentType.startsWith("image/")) {
      // GeoServer sometimes returns 200 XML ServiceException when a layer does not exist
      return new NextResponse(null, { status: 404 });
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (tileCache.size >= TILE_CACHE_MAX) {
      const oldest = tileCache.keys().next().value;
      if (oldest) tileCache.delete(oldest);
    }
    tileCache.set(cacheKey, { body: buf, contentType, fetchedAt: Date.now() });

    return new NextResponse(Buffer.from(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 504 });
  }
}
