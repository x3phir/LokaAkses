import { z } from "zod";
import { ApiError, endpoint, json } from "@/lib/api";
import { SOURCE } from "@/lib/domain";
import { getMagmaConfig } from "@/lib/magma-sync-core";
import type {
  MagmaLocationAwarenessData,
  MagmaLocationAwarenessResponse,
} from "@/lib/magma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CachedLocationEntry = {
  data: MagmaLocationAwarenessData;
  fetchedAt: number;
};

const CACHE_TTL_MS = 30 * 60_000; // 30 minutes fresh
const STALE_FALLBACK_MS = 6 * 3_600_000; // 6 hours stale fallback on upstream error
const CACHE_MAX = 400;
const MIN_GAP_MS = 3_000; // Guidebook compliance: >= 3s spacing to upstream MAGMA

type GlobalLocationCache = {
  __lokaaksesMagmaLocCache?: Map<string, CachedLocationEntry>;
  __lokaaksesMagmaLocInflight?: Map<string, Promise<CachedLocationEntry>>;
  __lokaaksesMagmaLocLastAt?: number;
};

const holder = globalThis as unknown as GlobalLocationCache;
const locCache = (holder.__lokaaksesMagmaLocCache ??= new Map());
const locInflight = (holder.__lokaaksesMagmaLocInflight ??= new Map());

const querySchema = z.object({
  lat: z.coerce
    .number()
    .min(-11.5, "Lintang harus berada di wilayah Indonesia (-11.5 s/d 6.5).")
    .max(6.5, "Lintang harus berada di wilayah Indonesia (-11.5 s/d 6.5)."),
  lng: z.coerce
    .number()
    .min(94.5, "Bujur harus berada di wilayah Indonesia (94.5 s/d 141.5).")
    .max(141.5, "Bujur harus berada di wilayah Indonesia (94.5 s/d 141.5)."),
});

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function normalizeLocationPayload(raw: unknown): MagmaLocationAwarenessData {
  const root = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;

  const parseVolcano = (obj: unknown) => {
    if (!obj || typeof obj !== "object") return null;
    const rec = obj as Record<string, unknown>;
    const namobj = str(rec.namobj);
    if (!namobj && !str(rec.remark)) return null;
    return {
      id: Number.isFinite(Number(rec.id)) ? Number(rec.id) : undefined,
      namobj: namobj ?? "Kawasan Gunung Api",
      indga: Number.isFinite(Number(rec.indga)) ? Number(rec.indga) : 0,
      remark: str(rec.remark),
    };
  };

  const gmRaw = d.ground_movement && typeof d.ground_movement === "object"
    ? (d.ground_movement as Record<string, unknown>)
    : null;
  const eqRaw = d.earthquake && typeof d.earthquake === "object"
    ? (d.earthquake as Record<string, unknown>)
    : null;
  const tsRaw = d.tsunami && typeof d.tsunami === "object"
    ? (d.tsunami as Record<string, unknown>)
    : null;

  return {
    provinsi: str(d.provinsi),
    kab_kota: str(d.kab_kota),
    volcano: parseVolcano(d.volcano),
    volcano_advisory: parseVolcano(d.volcano_advisory),
    ground_movement:
      gmRaw && (str(gmRaw.unsur) || str(gmRaw.keterangan))
        ? {
            id: Number.isFinite(Number(gmRaw.id)) ? Number(gmRaw.id) : undefined,
            unsur: str(gmRaw.unsur) ?? "Tercatat",
            keterangan: str(gmRaw.keterangan),
            wilayah: str(gmRaw.wilayah),
            zona: str(gmRaw.zona),
          }
        : null,
    earthquake:
      eqRaw && (str(eqRaw.kelas) || str(eqRaw.namobj))
        ? {
            krbid: str(eqRaw.krbid),
            kelas: str(eqRaw.kelas) ?? "Kawasan Rawan Gempabumi",
            namobj: str(eqRaw.namobj),
          }
        : null,
    tsunami:
      tsRaw && str(tsRaw.unsur)
        ? {
            unsur: str(tsRaw.unsur)!,
            wilayah: str(tsRaw.wilayah),
            tahun:
              typeof tsRaw.tahun === "number" || typeof tsRaw.tahun === "string"
                ? tsRaw.tahun
                : null,
          }
        : null,
  };
}

async function waitForGap() {
  const last = holder.__lokaaksesMagmaLocLastAt ?? 0;
  const elapsed = Date.now() - last;
  if (last > 0 && elapsed < MIN_GAP_MS) {
    await new Promise((r) => setTimeout(r, MIN_GAP_MS - elapsed));
  }
  holder.__lokaaksesMagmaLocLastAt = Date.now();
}

export async function GET(request: Request) {
  return endpoint(async () => {
    const q = new URL(request.url).searchParams;
    const parsed = querySchema.parse({ lat: q.get("lat"), lng: q.get("lng") });
    // Round to 4 decimals (~11m grid) for deterministic point-level cache reuse
    const lat = Number(parsed.lat.toFixed(4));
    const lng = Number(parsed.lng.toFixed(4));
    const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const now = Date.now();

    const cached = locCache.get(key);
    if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
      const body: MagmaLocationAwarenessResponse = {
        lat,
        lng,
        fetched_at: new Date(cached.fetchedAt).toISOString(),
        source_updated_at: null,
        cached: true,
        stale: false,
        source: SOURCE,
        source_endpoint: "/api/public/geohazard/my-location",
        data: cached.data,
      };
      return json(body);
    }

    let task = locInflight.get(key);
    if (!task) {
      task = (async () => {
        try {
          await waitForGap();
          const cfg = getMagmaConfig();
          const upstream = new URL(`${cfg.baseUrl}/api/public/geohazard/my-location`);
          upstream.searchParams.set("lat", String(lat));
          upstream.searchParams.set("lng", String(lng));

          const res = await fetch(upstream.toString(), {
            method: "GET",
            headers: {
              Accept: "application/json",
              "User-Agent": "LokaAkses/1.0 (+geohazard-location-check)",
            },
            cache: "no-store",
            signal: AbortSignal.timeout(12_000),
          });

          if (res.status === 429) {
            throw new ApiError(
              429,
              "Permintaan ke MAGMA sedang dibatasi (rate limit). Coba kembali dalam beberapa detik.",
              "magma_rate_limited"
            );
          }
          if (!res.ok) {
            throw new ApiError(
              502,
              `Layanan Geohazard Location Awareness MAGMA belum merespons (HTTP ${res.status}).`,
              "magma_upstream_error"
            );
          }

          const raw = (await res.json()) as { success?: boolean; message?: string };
          if (raw && raw.success === false) {
            throw new ApiError(
              502,
              raw.message || "MAGMA menolak permintaan lokasi titik tersebut.",
              "magma_rejected"
            );
          }

          const entry: CachedLocationEntry = {
            data: normalizeLocationPayload(raw),
            fetchedAt: Date.now(),
          };

          if (locCache.size >= CACHE_MAX) {
            const oldest = locCache.keys().next().value;
            if (oldest) locCache.delete(oldest);
          }
          locCache.set(key, entry);
          return entry;
        } finally {
          locInflight.delete(key);
        }
      })();
      locInflight.set(key, task);
    }

    try {
      const fresh = await task;
      const body: MagmaLocationAwarenessResponse = {
        lat,
        lng,
        fetched_at: new Date(fresh.fetchedAt).toISOString(),
        source_updated_at: null,
        cached: false,
        stale: false,
        source: SOURCE,
        source_endpoint: "/api/public/geohazard/my-location",
        data: fresh.data,
      };
      return json(body);
    } catch (err) {
      if (cached && now - cached.fetchedAt < STALE_FALLBACK_MS) {
        const body: MagmaLocationAwarenessResponse = {
          lat,
          lng,
          fetched_at: new Date(cached.fetchedAt).toISOString(),
          source_updated_at: null,
          cached: true,
          stale: true,
          source: SOURCE,
          source_endpoint: "/api/public/geohazard/my-location",
          data: cached.data,
        };
        return json(body);
      }
      throw err;
    }
  });
}
