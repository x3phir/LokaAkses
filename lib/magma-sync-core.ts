import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  VOLCANO_LEVEL_LABEL,
  type MagmaEarthquakeItem,
  type MagmaEarthquakeSnapshotPayload,
  type MagmaGroundMovementItem,
  type MagmaGroundMovementSnapshotPayload,
  type MagmaVolcanoStatusGroup,
  type MagmaVolcanoSnapshotPayload,
  type MagmaVolcanoVarItem,
} from "./magma";

const DEFAULT_MAGMA_BASE_URL = "https://vsi.esdm.go.id/data";
const PRIVATE_BUCKET = "magma-private";
const STATE_OBJECT_KEY = "token-state.json";
const LOCAL_CACHE_FILE = ".magma-cache.json";

// Bandung Raya bounding box (Kota Bandung, Kab. Bandung, Kab. Bandung Barat)
const BANDUNG_CENTER = { lat: -6.9147, lon: 107.6098 };
const BANDUNG_BBOX = { minLat: -7.35, maxLat: -6.65, minLon: 107.2, maxLon: 107.95 };
const WEST_JAVA_VOLCANO_BBOX = { minLat: -7.9, maxLat: -6.2, minLon: 106.3, maxLon: 108.9 };
const BANDUNG_VOLCANO_BBOX = { minLat: -7.45, maxLat: -6.55, minLon: 107.1, maxLon: 108.05 };

export type MagmaAuthState = {
  app_id: string;
  token: string | null;
  token_type: string;
  expired_at: string | null;
  days_remaining: number | null;
  last_login_at: string | null;
  login_retry_after_until: string | null;
  last_sync_at: string | null;
  last_sync_started_at: string | null;
  last_sync_error: string | null;
};

export type MagmaSyncOptions = {
  /** Override cooldown check (still enforces >= 3s gap and >= 60m login cooldown). */
  force?: boolean;
  /** Minimum seconds allowed between forced sync triggers (default 60s for HTTP, 0 for CLI). */
  minForceGapSec?: number;
};

export type MagmaSyncResult = {
  status: "synced" | "skipped_cooldown" | "skipped_unconfigured" | "degraded";
  reason?: string;
  synced_at: string;
  token_reused: boolean;
  token_expires_at: string | null;
  endpoints: {
    volcano_status?: { changed: boolean; count: number };
    ground_movement?: { changed: boolean; count: number };
    earthquake?: { changed: boolean; count: number };
  };
  hazard_zones_created: number;
};

type GlobalMagmaHolder = {
  __lokaaksesMagmaState?: MagmaAuthState | null;
  __lokaaksesMagmaLastReqAt?: number;
  __lokaaksesMagmaInflightSync?: Promise<MagmaSyncResult> | null;
  __lokaaksesMagmaInflightLogin?: Promise<string> | null;
  __lokaaksesMagmaBucketReady?: boolean;
};

const globalHolder = globalThis as unknown as GlobalMagmaHolder;

export function getMagmaConfig() {
  const baseUrl = (process.env.MAGMA_BASE_URL || DEFAULT_MAGMA_BASE_URL).trim().replace(/\/+$/, "");
  const appId = (process.env.MAGMA_APP_ID || "").trim();
  const secretKey = (process.env.MAGMA_SECRET_KEY || "").trim();
  const envBearerToken = (process.env.MAGMA_BEARER_TOKEN || "").trim() || null;

  // Hard security/rate-limit floors:
  // - Request gap NEVER below 3 seconds (default 5s)
  // - Login interval NEVER below 60 minutes (max 1/hour)
  // - Sync interval NEVER below 1 minute (default 15m)
  const syncIntervalMin = Math.max(1, Number(process.env.MAGMA_SYNC_INTERVAL_MIN || process.env.SYNC_INTERVAL_MIN || 15) || 15);
  const requestGapSec = Math.max(3, Number(process.env.MAGMA_MIN_REQUEST_GAP_SEC || 5) || 5);
  const loginMinIntervalMin = Math.max(60, Number(process.env.MAGMA_LOGIN_MIN_INTERVAL_MIN || 60) || 60);
  const expireAfterHour = Math.max(1, Number(process.env.EXPIRE_AFTER_HOUR || 6) || 6);
  const checkAreaRadiusM = Math.max(100, Number(process.env.CHECK_AREA_RADIUS_M || 500) || 500);
  const retentionDays = Math.max(1, Number(process.env.SNAPSHOT_RETENTION_DAY || 7) || 7);
  const activeEventDays = Math.max(1, Number(process.env.MAGMA_ACTIVE_EVENT_DAYS || 30) || 30);

  return {
    baseUrl,
    appId,
    secretKey,
    envBearerToken,
    configured: Boolean(appId && secretKey),
    syncIntervalMs: syncIntervalMin * 60_000,
    requestGapMs: requestGapSec * 1_000,
    loginCooldownMs: loginMinIntervalMin * 60_000,
    expireAfterMs: expireAfterHour * 3_600_000,
    checkAreaRadiusM,
    retentionDays,
    activeEventDays,
  };
}

function emptyState(appId: string): MagmaAuthState {
  return {
    app_id: appId,
    token: null,
    token_type: "Bearer",
    expired_at: null,
    days_remaining: null,
    last_login_at: null,
    login_retry_after_until: null,
    last_sync_at: null,
    last_sync_started_at: null,
    last_sync_error: null,
  };
}

function sha256(obj: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(obj)).digest("hex");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/(secret_key=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(app_id=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, "$1[REDACTED]");
}

function decodeJwtExpIso(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    const exp = Number(payload.exp);
    if (Number.isFinite(exp) && exp > 1_600_000_000) {
      return new Date(exp * 1000).toISOString();
    }
  } catch {
    /* Token may be opaque rather than JWT. */
  }
  return null;
}

function parseMagmaExpiry(token: string, expiredAtRaw: unknown, daysRemainingRaw: unknown): string {
  const jwtExp = decodeJwtExpIso(token);
  if (jwtExp) return jwtExp;

  if (typeof expiredAtRaw === "string" && expiredAtRaw.trim()) {
    const cleaned = expiredAtRaw.trim();
    // Official docs: "2028-04-09 00:00:00" expires at end of that day (00:00 UTC next day / 07:00 WIB)
    const normalized = cleaned.includes("T") ? cleaned : `${cleaned.replace(" ", "T")}Z`;
    const parsed = Date.parse(normalized);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }

  const days = Number(daysRemainingRaw);
  const safeDays = Number.isFinite(days) && days > 0 ? days : 1;
  return new Date(Date.now() + safeDays * 86_400_000).toISOString();
}

function isTokenValid(state: MagmaAuthState | null, appId: string, now = Date.now()): boolean {
  if (!state || !state.token || state.app_id !== appId) return false;
  if (!state.expired_at) return true;
  const expMs = Date.parse(state.expired_at);
  if (!Number.isFinite(expMs)) return true;
  // 5-minute safety buffer before expiry
  return expMs - 5 * 60_000 > now;
}

function localCachePath(): string {
  return path.resolve(process.cwd(), LOCAL_CACHE_FILE);
}

function readLocalCache(appId: string): MagmaAuthState | null {
  try {
    const file = localCachePath();
    if (!fs.existsSync(file)) return null;
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<MagmaAuthState>;
    if (!parsed || parsed.app_id !== appId) return null;
    return { ...emptyState(appId), ...parsed };
  } catch {
    return null;
  }
}

function writeLocalCache(state: MagmaAuthState): void {
  try {
    fs.writeFileSync(localCachePath(), JSON.stringify(state, null, 2), { encoding: "utf8", mode: 0o600 });
  } catch {
    /* Read-only serverless filesystem (e.g. Vercel): ignore cleanly. */
  }
}

async function ensurePrivateBucket(db: SupabaseClient): Promise<boolean> {
  if (globalHolder.__lokaaksesMagmaBucketReady) return true;
  try {
    const existing = await db.storage.getBucket(PRIVATE_BUCKET);
    if (!existing.error && existing.data) {
      globalHolder.__lokaaksesMagmaBucketReady = true;
      return true;
    }
    const created = await db.storage.createBucket(PRIVATE_BUCKET, {
      public: false,
      fileSizeLimit: 65_536,
      allowedMimeTypes: ["application/json"],
    });
    if (!created.error || created.error.message.toLowerCase().includes("already exists")) {
      globalHolder.__lokaaksesMagmaBucketReady = true;
      return true;
    }
  } catch {
    /* Fall back to local/memory cache if storage admin call fails. */
  }
  return false;
}

async function readAuthState(db: SupabaseClient, appId: string, envBearerToken: string | null): Promise<MagmaAuthState> {
  // Always try shared private storage first so serverless instances & CLI share one token/cooldown
  try {
    const bucketOk = await ensurePrivateBucket(db);
    if (bucketOk) {
      const dl = await db.storage.from(PRIVATE_BUCKET).download(STATE_OBJECT_KEY);
      if (!dl.error && dl.data) {
        const text = await dl.data.text();
        const parsed = JSON.parse(text) as Partial<MagmaAuthState>;
        if (parsed && parsed.app_id === appId) {
          const merged: MagmaAuthState = { ...emptyState(appId), ...parsed };
          globalHolder.__lokaaksesMagmaState = merged;
          writeLocalCache(merged);
          return merged;
        }
      }
    }
  } catch {
    /* Fall through to memory/local cache. */
  }

  if (globalHolder.__lokaaksesMagmaState && globalHolder.__lokaaksesMagmaState.app_id === appId) {
    return globalHolder.__lokaaksesMagmaState;
  }

  const local = readLocalCache(appId);
  if (local) {
    globalHolder.__lokaaksesMagmaState = local;
    return local;
  }

  const fresh = emptyState(appId);
  if (envBearerToken) {
    fresh.token = envBearerToken;
    fresh.expired_at = decodeJwtExpIso(envBearerToken);
  }
  globalHolder.__lokaaksesMagmaState = fresh;
  return fresh;
}

async function persistAuthState(db: SupabaseClient, state: MagmaAuthState): Promise<void> {
  globalHolder.__lokaaksesMagmaState = state;
  writeLocalCache(state);
  try {
    const bucketOk = await ensurePrivateBucket(db);
    if (!bucketOk) return;
    const bytes = Buffer.from(JSON.stringify(state), "utf8");
    await db.storage.from(PRIVATE_BUCKET).upload(STATE_OBJECT_KEY, bytes, {
      contentType: "application/json",
      upsert: true,
    });
  } catch {
    /* Memory & local cache still hold the token safely. */
  }
}

async function waitForRequestGap(gapMs: number): Promise<void> {
  const safeGap = Math.max(3_000, gapMs);
  const lastAt = globalHolder.__lokaaksesMagmaLastReqAt ?? 0;
  const elapsed = Date.now() - lastAt;
  if (lastAt > 0 && elapsed < safeGap) {
    await sleep(safeGap - elapsed);
  }
  globalHolder.__lokaaksesMagmaLastReqAt = Date.now();
}

async function acquireToken(
  db: SupabaseClient,
  state: MagmaAuthState
): Promise<{ token: string; reused: boolean; state: MagmaAuthState }> {
  const cfg = getMagmaConfig();
  const now = Date.now();

  if (isTokenValid(state, cfg.appId, now) && state.token) {
    return { token: state.token, reused: true, state };
  }

  if (globalHolder.__lokaaksesMagmaInflightLogin) {
    const token = await globalHolder.__lokaaksesMagmaInflightLogin;
    const latest = globalHolder.__lokaaksesMagmaState ?? state;
    return { token, reused: true, state: latest };
  }

  // Enforce Retry-After from previous 429
  if (state.login_retry_after_until) {
    const until = Date.parse(state.login_retry_after_until);
    if (Number.isFinite(until) && now < until) {
      const waitSec = Math.ceil((until - now) / 1000);
      throw new Error(`MAGMA login ditahan sesuai Retry-After (${waitSec} detik tersisa).`);
    }
  }

  // Enforce strict 1 login / hour per credential
  if (state.last_login_at) {
    const sinceLast = now - Date.parse(state.last_login_at);
    if (Number.isFinite(sinceLast) && sinceLast < cfg.loginCooldownMs) {
      const waitMin = Math.ceil((cfg.loginCooldownMs - sinceLast) / 60_000);
      throw new Error(`Batas login MAGMA (1x/jam) aktif; menunggu ${waitMin} menit lagi.`);
    }
  }

  const loginTask = (async () => {
    // Persist login attempt timestamp BEFORE hitting upstream to prevent concurrent double logins
    const attempting: MagmaAuthState = {
      ...state,
      last_login_at: new Date().toISOString(),
    };
    await persistAuthState(db, attempting);
    await waitForRequestGap(cfg.requestGapMs);

    const loginUrl = new URL(`${cfg.baseUrl}/api/login/stakeholder`);
    loginUrl.searchParams.set("app_id", cfg.appId);
    loginUrl.searchParams.set("secret_key", cfg.secretKey);

    const res = await fetch(loginUrl.toString(), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "User-Agent": "LokaAkses/1.0 (+server-sync)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });

    if (res.status === 429) {
      const retrySec = Math.max(60, Number(res.headers.get("retry-after") || 3600) || 3600);
      const retryState: MagmaAuthState = {
        ...attempting,
        login_retry_after_until: new Date(Date.now() + retrySec * 1000).toISOString(),
        last_sync_error: `HTTP 429 login rate-limited (Retry-After ${retrySec}s)`,
      };
      await persistAuthState(db, retryState);
      throw new Error(`MAGMA login dibatasi (429). Coba lagi setelah ${retrySec} detik.`);
    }

    if (!res.ok) {
      const failState: MagmaAuthState = {
        ...attempting,
        last_sync_error: `MAGMA login gagal (HTTP ${res.status})`,
      };
      await persistAuthState(db, failState);
      throw new Error(`MAGMA login gagal (HTTP ${res.status}).`);
    }

    const body = (await res.json()) as {
      token?: unknown;
      type?: unknown;
      days_remaining?: unknown;
      expired_at?: unknown;
    };
    if (typeof body.token !== "string" || !body.token.trim()) {
      throw new Error("Respons login MAGMA tidak menyertakan Bearer token.");
    }

    const token = body.token.trim();
    const expiredAt = parseMagmaExpiry(token, body.expired_at, body.days_remaining);
    const saved: MagmaAuthState = {
      ...attempting,
      token,
      token_type: typeof body.type === "string" ? body.type : "Bearer",
      expired_at: expiredAt,
      days_remaining: Number.isFinite(Number(body.days_remaining)) ? Number(body.days_remaining) : null,
      login_retry_after_until: null,
      last_sync_error: null,
    };
    await persistAuthState(db, saved);
    return token;
  })();

  globalHolder.__lokaaksesMagmaInflightLogin = loginTask;
  try {
    const token = await loginTask;
    return { token, reused: false, state: globalHolder.__lokaaksesMagmaState ?? state };
  } finally {
    globalHolder.__lokaaksesMagmaInflightLogin = null;
  }
}

async function fetchMagmaJson<T>(endpointPath: string, token: string, gapMs: number): Promise<T> {
  const cfg = getMagmaConfig();
  await waitForRequestGap(gapMs);

  const url = `${cfg.baseUrl}${endpointPath}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "LokaAkses/1.0 (+server-sync)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  if (res.status === 401) {
    const err = new Error("MAGMA API mengembalikan 401 Unauthorized.") as Error & { status?: number };
    err.status = 401;
    throw err;
  }
  if (res.status === 429) {
    const retry = res.headers.get("retry-after") || "60";
    const err = new Error(`MAGMA API rate-limited (429, Retry-After ${retry}s).`) as Error & { status?: number };
    err.status = 429;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`MAGMA API ${endpointPath} gagal (HTTP ${res.status}).`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

function parseWibTimestamp(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/[Zz]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const ms = Date.parse(`${trimmed}T00:00:00+07:00`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const iso = trimmed.replace(/\s+/, "T") + (trimmed.length === 16 ? ":00" : "") + "+07:00";
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function newestIso(candidates: (string | null | undefined)[]): string | null {
  let best = -Infinity;
  for (const c of candidates) {
    const iso = parseWibTimestamp(c);
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (ms > best) best = ms;
  }
  return Number.isFinite(best) ? new Date(best).toISOString() : null;
}

function circlePolygon(centerLon: number, centerLat: number, radiusKm: number, points = 24): GeoJSON.Polygon {
  const coords: [number, number][] = [];
  const latRad = (centerLat * Math.PI) / 180;
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const dLat = (radiusKm / 111.32) * Math.sin(angle);
    const dLon = (radiusKm / (111.32 * Math.cos(latRad))) * Math.cos(angle);
    coords.push([Number((centerLon + dLon).toFixed(6)), Number((centerLat + dLat).toFixed(6))]);
  }
  return { type: "Polygon", coordinates: [coords] };
}

function extractOfficialRadiusKm(rekomendasi: string | null | undefined): number | null {
  if (!rekomendasi) return null;
  const plain = rekomendasi.replace(/<[^>]+>/g, " ");
  const matches = [...plain.matchAll(/radius\s+(?:sekitar\s+)?(\d+(?:[.,]\d+)?)\s*(km|kilometer|m|meter)\b/gi)];
  let maxKm: number | null = null;
  for (const m of matches) {
    const num = Number(m[1].replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) continue;
    const unit = m[2].toLowerCase();
    const km = unit.startsWith("km") || unit === "kilometer" ? num : num / 1000;
    if (km >= 0.1 && km <= 20 && (maxKm === null || km > maxKm)) {
      maxKm = km;
    }
  }
  return maxKm;
}

function normalizeVolcanoVarItem(raw: Record<string, unknown>): MagmaVolcanoVarItem | null {
  const ga = (raw.gunung_api ?? {}) as Record<string, unknown>;
  const lap = (raw.laporan_terakhir ?? {}) as Record<string, unknown>;
  const coord = (ga.koordinat ?? {}) as Record<string, unknown>;
  const lat = Number(coord.latitude);
  const lon = Number(coord.longitude);
  const code = typeof ga.code === "string" ? ga.code : "";
  const nama = typeof ga.nama === "string" ? ga.nama : "";
  if (!code || !nama || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const gempaRaw = (lap.gempa ?? null) as Record<string, unknown> | null;
  const gempaDesk = Array.isArray(gempaRaw?.deskripsi)
    ? gempaRaw.deskripsi.filter((x): x is string => typeof x === "string")
    : typeof gempaRaw?.deskripsi === "string"
      ? [gempaRaw.deskripsi]
      : [];

  const visualRaw = (lap.visual ?? null) as Record<string, unknown> | null;
  const klimRaw = (lap.klimatologi ?? null) as Record<string, unknown> | null;

  return {
    gunung_api: {
      code,
      nama,
      deskripsi: typeof ga.deskripsi === "string" ? ga.deskripsi : "",
      status: Number(ga.status) || 1,
      koordinat: { latitude: lat, longitude: lon },
      elevation: Number(ga.elevation) || 0,
    },
    laporan_terakhir: {
      noticenumber: String(lap.noticenumber ?? ""),
      tanggal: String(lap.tanggal ?? ""),
      dibuat_oleh: String(lap.dibuat_oleh ?? ""),
      visual: visualRaw
        ? {
            deskripsi: typeof visualRaw.deskripsi === "string" ? visualRaw.deskripsi : null,
            lainnya: typeof visualRaw.lainnya === "string" ? visualRaw.lainnya : null,
            foto: typeof visualRaw.foto === "string" ? visualRaw.foto : null,
          }
        : null,
      klimatologi: klimRaw
        ? { deskripsi: typeof klimRaw.deskripsi === "string" ? klimRaw.deskripsi : null }
        : null,
      gempa: gempaRaw
        ? {
            deskripsi: gempaDesk,
            grafik: typeof gempaRaw.grafik === "string" ? gempaRaw.grafik : null,
          }
        : null,
      rekomendasi: typeof lap.rekomendasi === "string" ? lap.rekomendasi : null,
    },
    url: typeof raw.url === "string" ? raw.url : undefined,
    share: (raw.share as MagmaVolcanoVarItem["share"]) ?? undefined,
  };
}

function normalizeGroundMovementItem(raw: Record<string, unknown>): MagmaGroundMovementItem | null {
  const id = typeof raw.id === "string" ? raw.id : String(raw.id ?? "");
  const judul = typeof raw.judul === "string" ? raw.judul : "";
  if (!id || !judul) return null;
  const lat = Number(raw.latitude);
  const lon = Number(raw.longitude);
  return {
    id,
    judul,
    pelapor: typeof raw.pelapor === "string" ? raw.pelapor : null,
    local_datetime: String(raw.local_datetime ?? ""),
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : null,
    time_zone: typeof raw.time_zone === "string" ? raw.time_zone : "WIB",
    iso_datetime: typeof raw.iso_datetime === "string" ? raw.iso_datetime : null,
    latitude: Number.isFinite(lat) ? lat : NaN,
    longitude: Number.isFinite(lon) ? lon : NaN,
    provinsi: typeof raw.provinsi === "string" ? raw.provinsi : null,
    kabupaten_kota: typeof raw.kabupaten_kota === "string" ? raw.kabupaten_kota : null,
    kecamatan: typeof raw.kecamatan === "string" ? raw.kecamatan : null,
    kelurahan: typeof raw.kelurahan === "string" ? raw.kelurahan : null,
    deskripsi: typeof raw.deskripsi === "string" ? raw.deskripsi : null,
    kerentanan: typeof raw.kerentanan === "string" ? raw.kerentanan : null,
    rekomendasi: typeof raw.rekomendasi === "string" ? raw.rekomendasi : null,
    url: typeof raw.url === "string" ? raw.url : undefined,
    thumbnail: typeof raw.thumbnail === "string" ? raw.thumbnail : null,
    share: (raw.share as MagmaGroundMovementItem["share"]) ?? undefined,
  };
}

function normalizeEarthquakeItem(raw: Record<string, unknown>): MagmaEarthquakeItem | null {
  const id = typeof raw.id === "string" ? raw.id : String(raw.id ?? "");
  const judul = typeof raw.judul === "string" ? raw.judul : "";
  if (!id || !judul) return null;
  const lat = Number(raw.latitude);
  const lon = Number(raw.longitude);
  const mag = Number(raw.magnitude);
  const depth = Number(raw.kedalaman);
  return {
    id,
    judul,
    deskripsi: typeof raw.deskripsi === "string" ? raw.deskripsi : null,
    rekomendasi: typeof raw.rekomendasi === "string" ? raw.rekomendasi : null,
    date: typeof raw.date === "string" ? raw.date : null,
    local_datetime: String(raw.local_datetime ?? raw.date ?? ""),
    time_zone: typeof raw.time_zone === "string" ? raw.time_zone : typeof raw.zone === "string" ? raw.zone : "WIB",
    magnitude: Number.isFinite(mag) ? mag : 0,
    kedalaman: Number.isFinite(depth) ? depth : 0,
    latitude: Number.isFinite(lat) ? lat : NaN,
    longitude: Number.isFinite(lon) ? lon : NaN,
    lokasi: typeof raw.lokasi === "string" ? raw.lokasi : null,
    kota_terdekat: typeof raw.kota_terdekat === "string" ? raw.kota_terdekat : null,
    zone: typeof raw.zone === "string" ? raw.zone : null,
    intensitas: typeof raw.intensitas === "string" ? raw.intensitas : null,
    berpotensi_tsunami: Boolean(raw.berpotensi_tsunami),
    url: typeof raw.url === "string" ? raw.url : undefined,
    thumbnail: typeof raw.thumbnail === "string" ? raw.thumbnail : null,
    share: (raw.share as MagmaEarthquakeItem["share"]) ?? undefined,
  };
}

function distSqToBandung(lat: number, lon: number): number {
  const dLat = lat - BANDUNG_CENTER.lat;
  const dLon = lon - BANDUNG_CENTER.lon;
  return dLat * dLat + dLon * dLon;
}

function inBox(lat: number, lon: number, box: { minLat: number; maxLat: number; minLon: number; maxLon: number }): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= box.minLat &&
    lat <= box.maxLat &&
    lon >= box.minLon &&
    lon <= box.maxLon
  );
}

async function upsertSnapshot(
  db: SupabaseClient,
  endpointKey: "volcano_status" | "ground_movement" | "earthquake",
  payload: unknown,
  sourceUpdatedAt: string | null,
  fetchedAt: string,
  expiresAt: string
): Promise<{ snapshotId: number; changed: boolean }> {
  const payloadHash = sha256(payload);
  const latestRes = await db
    .from("magma_snapshots")
    .select("id, payload_hash")
    .eq("endpoint_key", endpointKey)
    .order("fetched_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latestRes.error) {
    throw new Error(`Gagal membaca snapshot ${endpointKey}: ${latestRes.error.message}`);
  }

  // TRD §5.3: if hash is unchanged, refresh only fetched_at / expires_at / source_updated_at
  if (latestRes.data && latestRes.data.payload_hash === payloadHash) {
    const upd = await db
      .from("magma_snapshots")
      .update({
        fetched_at: fetchedAt,
        expires_at: expiresAt,
        source_updated_at: sourceUpdatedAt,
      })
      .eq("id", latestRes.data.id);
    if (upd.error) {
      throw new Error(`Gagal memperbarui kesegaran snapshot ${endpointKey}: ${upd.error.message}`);
    }
    return { snapshotId: latestRes.data.id as number, changed: false };
  }

  const ins = await db
    .from("magma_snapshots")
    .insert({
      endpoint_key: endpointKey,
      payload_json: payload,
      payload_hash: payloadHash,
      source_updated_at: sourceUpdatedAt,
      fetched_at: fetchedAt,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (ins.error || !ins.data) {
    throw new Error(`Gagal menyimpan snapshot ${endpointKey}: ${ins.error?.message ?? "unknown"}`);
  }
  return { snapshotId: ins.data.id as number, changed: true };
}

async function replaceHazardZonesForType(
  db: SupabaseClient,
  hazardType: "VOLCANO_RADIUS" | "GROUND_MOVEMENT",
  rows: Array<{
    snapshot_id: number;
    hazard_type: "VOLCANO_RADIUS" | "GROUND_MOVEMENT";
    zone_kind: "OFFICIAL_AREA" | "CHECK_AREA";
    source_ref: string;
    label: string;
    official_level_raw: string | null;
    is_active: boolean;
    geometry: GeoJSON.Polygon;
  }>
): Promise<number> {
  const deactivate = await db
    .from("hazard_zones")
    .update({ is_active: false })
    .eq("hazard_type", hazardType)
    .eq("is_active", true);

  if (deactivate.error) {
    throw new Error(`Gagal menonaktifkan zona lama ${hazardType}: ${deactivate.error.message}`);
  }

  if (!rows.length) return 0;

  const ins = await db.from("hazard_zones").insert(rows);
  if (ins.error) {
    throw new Error(`Gagal menyimpan zona bahaya ${hazardType}: ${ins.error.message}`);
  }
  return rows.length;
}

async function cleanupExpiredSnapshots(db: SupabaseClient, retentionDays: number, keepIds: number[]): Promise<void> {
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
  let query = db.from("magma_snapshots").delete().lt("fetched_at", cutoff);
  if (keepIds.length > 0) {
    query = query.not("id", "in", `(${keepIds.join(",")})`);
  }
  await query;
}

export async function runMagmaSyncCore(
  db: SupabaseClient,
  options: MagmaSyncOptions = {}
): Promise<MagmaSyncResult> {
  const cfg = getMagmaConfig();
  const nowIso = new Date().toISOString();

  if (!cfg.configured) {
    return {
      status: "skipped_unconfigured",
      reason: "MAGMA_APP_ID dan MAGMA_SECRET_KEY belum dikonfigurasi di environment server.",
      synced_at: nowIso,
      token_reused: false,
      token_expires_at: null,
      endpoints: {},
      hazard_zones_created: 0,
    };
  }

  if (globalHolder.__lokaaksesMagmaInflightSync) {
    return globalHolder.__lokaaksesMagmaInflightSync;
  }

  const task = (async (): Promise<MagmaSyncResult> => {
    let state = await readAuthState(db, cfg.appId, cfg.envBearerToken);
    const nowMs = Date.now();

    // Cross-instance sync lock: if another instance started a sync < 90s ago, skip
    if (state.last_sync_started_at) {
      const startedAge = nowMs - Date.parse(state.last_sync_started_at);
      if (Number.isFinite(startedAge) && startedAge >= 0 && startedAge < 90_000) {
        return {
          status: "skipped_cooldown",
          reason: "Sinkronisasi sedang berjalan pada proses lain.",
          synced_at: state.last_sync_at ?? nowIso,
          token_reused: true,
          token_expires_at: state.expired_at,
          endpoints: {},
          hazard_zones_created: 0,
        };
      }
    }

    // Cooldown guard
    const effectiveCooldownMs = options.force
      ? Math.max(0, options.minForceGapSec ?? 60) * 1_000
      : cfg.syncIntervalMs;
    if (state.last_sync_at && effectiveCooldownMs > 0) {
      const elapsed = nowMs - Date.parse(state.last_sync_at);
      if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < effectiveCooldownMs) {
        const remainSec = Math.ceil((effectiveCooldownMs - elapsed) / 1000);
        return {
          status: "skipped_cooldown",
          reason: `Cache MAGMA masih segar; sinkronisasi berikutnya dalam ${remainSec} detik.`,
          synced_at: state.last_sync_at,
          token_reused: true,
          token_expires_at: state.expired_at,
          endpoints: {},
          hazard_zones_created: 0,
        };
      }
    }

    // Mark sync started
    state = { ...state, last_sync_started_at: new Date().toISOString() };
    await persistAuthState(db, state);

    let token: string;
    let tokenReused = true;
    try {
      const acquired = await acquireToken(db, state);
      token = acquired.token;
      tokenReused = acquired.reused;
      state = acquired.state;
    } catch (err) {
      const msg = sanitizeErrorMessage(err);
      await persistAuthState(db, {
        ...state,
        last_sync_started_at: null,
        last_sync_error: msg,
      });
      return {
        status: "degraded",
        reason: msg,
        synced_at: state.last_sync_at ?? new Date().toISOString(),
        token_reused: false,
        token_expires_at: state.expired_at,
        endpoints: {},
        hazard_zones_created: 0,
      };
    }

    try {
      // 1. Volcano status summary + latest VAR (spaced by >= 5s)
      const statusSummaryRaw = await fetchMagmaJson<{
        url?: string;
        latest?: MagmaVolcanoStatusGroup[];
      }>("/api/v2/volcano/list/status-date", token, cfg.requestGapMs);

      const varRaw = await fetchMagmaJson<unknown>("/api/v2/volcano/var", token, cfg.requestGapMs);
      const varListRaw = Array.isArray(varRaw)
        ? varRaw
        : Array.isArray((varRaw as { data?: unknown })?.data)
          ? ((varRaw as { data: unknown[] }).data)
          : [];

      const allVolcanoes = varListRaw
        .map((item) => normalizeVolcanoVarItem((item ?? {}) as Record<string, unknown>))
        .filter((x): x is MagmaVolcanoVarItem => x !== null);

      // Focus on Jawa Barat volcanoes sorted by distance to Bandung Raya (fallback: closest 8 nationally)
      const westJavaVolcanoes = allVolcanoes
        .filter((v) => inBox(v.gunung_api.koordinat.latitude, v.gunung_api.koordinat.longitude, WEST_JAVA_VOLCANO_BBOX))
        .sort(
          (a, b) =>
            distSqToBandung(a.gunung_api.koordinat.latitude, a.gunung_api.koordinat.longitude) -
            distSqToBandung(b.gunung_api.koordinat.latitude, b.gunung_api.koordinat.longitude)
        );
      const selectedVolcanoes =
        westJavaVolcanoes.length > 0
          ? westJavaVolcanoes
          : [...allVolcanoes]
              .sort(
                (a, b) =>
                  distSqToBandung(a.gunung_api.koordinat.latitude, a.gunung_api.koordinat.longitude) -
                  distSqToBandung(b.gunung_api.koordinat.latitude, b.gunung_api.koordinat.longitude)
              )
              .slice(0, 8);

      const volcanoPayload: MagmaVolcanoSnapshotPayload = {
        source_endpoints: ["/api/v2/volcano/list/status-date", "/api/v2/volcano/var"],
        status_summary: {
          url: statusSummaryRaw.url ?? "https://vsi.esdm.go.id",
          latest: Array.isArray(statusSummaryRaw.latest) ? statusSummaryRaw.latest : [],
        },
        data: selectedVolcanoes,
        meta: {
          total: allVolcanoes.length,
          current_page: 1,
          per_page: selectedVolcanoes.length,
        },
      };
      const volcanoSourceUpdated = newestIso(selectedVolcanoes.map((v) => v.laporan_terakhir.tanggal));

      // 2. Ground movement (Jawa Barat, province_id=32)
      const gmRaw = await fetchMagmaJson<{
        data?: unknown[];
        links?: Record<string, string | null>;
        meta?: { total: number; current_page: number; last_page: number; per_page: number };
      }>("/api/v2/ground-movement/filter?province_id=32&page=1", token, cfg.requestGapMs);

      const gmItems = (Array.isArray(gmRaw.data) ? gmRaw.data : [])
        .map((item) => normalizeGroundMovementItem((item ?? {}) as Record<string, unknown>))
        .filter((x): x is MagmaGroundMovementItem => x !== null);

      const groundMovementPayload: MagmaGroundMovementSnapshotPayload = {
        source_endpoints: ["/api/v2/ground-movement/filter?province_id=32&page=1"],
        data: gmItems,
        links: gmRaw.links,
        meta: gmRaw.meta,
      };
      const gmSourceUpdated = newestIso(gmItems.flatMap((g) => [g.updated_at, g.iso_datetime, g.local_datetime]));

      // 3. Earthquake geological analyses (latest page)
      const eqRaw = await fetchMagmaJson<{
        data?: unknown[];
        links?: Record<string, string | null>;
        meta?: { total: number; current_page: number; last_page: number; per_page: number };
      }>("/api/v2/earthquake-tsunami?page=1", token, cfg.requestGapMs);

      const eqItems = (Array.isArray(eqRaw.data) ? eqRaw.data : [])
        .map((item) => normalizeEarthquakeItem((item ?? {}) as Record<string, unknown>))
        .filter((x): x is MagmaEarthquakeItem => x !== null);

      const earthquakePayload: MagmaEarthquakeSnapshotPayload = {
        source_endpoints: ["/api/v2/earthquake-tsunami?page=1"],
        data: eqItems,
        links: eqRaw.links,
        meta: eqRaw.meta,
      };
      const eqSourceUpdated = newestIso(eqItems.flatMap((e) => [e.local_datetime, e.date]));

      const fetchedAt = new Date().toISOString();
      const expiresAt = new Date(Date.now() + cfg.expireAfterMs).toISOString();

      const volRes = await upsertSnapshot(db, "volcano_status", volcanoPayload, volcanoSourceUpdated, fetchedAt, expiresAt);
      const gmRes = await upsertSnapshot(db, "ground_movement", groundMovementPayload, gmSourceUpdated, fetchedAt, expiresAt);
      const eqRes = await upsertSnapshot(db, "earthquake", earthquakePayload, eqSourceUpdated, fetchedAt, expiresAt);

      let zonesCreated = 0;

      // Update VOLCANO_RADIUS zones if volcano snapshot changed (only when status >= 2 AND PVMBG states an explicit radius)
      if (volRes.changed) {
        const volcanoZones = selectedVolcanoes
          .filter(
            (v) =>
              v.gunung_api.status >= 2 &&
              inBox(v.gunung_api.koordinat.latitude, v.gunung_api.koordinat.longitude, BANDUNG_VOLCANO_BBOX)
          )
          .map((v) => {
            const radiusKm = extractOfficialRadiusKm(v.laporan_terakhir.rekomendasi);
            if (radiusKm === null) return null;
            return {
              snapshot_id: volRes.snapshotId,
              hazard_type: "VOLCANO_RADIUS" as const,
              zone_kind: "OFFICIAL_AREA" as const,
              source_ref: `${v.gunung_api.code}:${v.laporan_terakhir.noticenumber}`,
              label: `Radius ${radiusKm.toLocaleString("id-ID")} km G. ${v.gunung_api.nama} (${v.gunung_api.code})`,
              official_level_raw: VOLCANO_LEVEL_LABEL[v.gunung_api.status] ?? `Level ${v.gunung_api.status}`,
              is_active: true,
              geometry: circlePolygon(v.gunung_api.koordinat.longitude, v.gunung_api.koordinat.latitude, radiusKm),
            };
          })
          .filter((z): z is NonNullable<typeof z> => z !== null);

        zonesCreated += await replaceHazardZonesForType(db, "VOLCANO_RADIUS", volcanoZones);
      }

      // Update GROUND_MOVEMENT CHECK_AREA zones if ground_movement snapshot changed
      if (gmRes.changed) {
        const activeCutoffMs = Date.now() - cfg.activeEventDays * 86_400_000;
        const radiusKm = cfg.checkAreaRadiusM / 1000;
        const gmZones = gmItems
          .filter((gm) => {
            if (!inBox(gm.latitude, gm.longitude, BANDUNG_BBOX)) return false;
            const tsIso = parseWibTimestamp(gm.iso_datetime || gm.local_datetime || gm.updated_at);
            if (!tsIso) return true;
            return Date.parse(tsIso) >= activeCutoffMs;
          })
          .map((gm) => ({
            snapshot_id: gmRes.snapshotId,
            hazard_type: "GROUND_MOVEMENT" as const,
            zone_kind: "CHECK_AREA" as const,
            source_ref: gm.id,
            label: `Area Pemeriksaan Gerakan Tanah · ${gm.kecamatan ?? gm.kabupaten_kota ?? gm.judul.slice(0, 60)}`,
            official_level_raw: gm.kerentanan ? gm.kerentanan.slice(0, 200) : null,
            is_active: true,
            geometry: circlePolygon(gm.longitude, gm.latitude, radiusKm),
          }));

        zonesCreated += await replaceHazardZonesForType(db, "GROUND_MOVEMENT", gmZones);
      }

      // Retention cleanup
      await cleanupExpiredSnapshots(db, cfg.retentionDays, [volRes.snapshotId, gmRes.snapshotId, eqRes.snapshotId]);

      await persistAuthState(db, {
        ...state,
        last_sync_at: fetchedAt,
        last_sync_started_at: null,
        last_sync_error: null,
      });

      return {
        status: "synced",
        synced_at: fetchedAt,
        token_reused: tokenReused,
        token_expires_at: state.expired_at,
        endpoints: {
          volcano_status: { changed: volRes.changed, count: selectedVolcanoes.length },
          ground_movement: { changed: gmRes.changed, count: gmItems.length },
          earthquake: { changed: eqRes.changed, count: eqItems.length },
        },
        hazard_zones_created: zonesCreated,
      };
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg = sanitizeErrorMessage(err);
      // TRD §5.2 item 3: on 401 before login cooldown expires, clear invalid token but DO NOT re-login immediately
      const nextState: MagmaAuthState = {
        ...state,
        token: status === 401 ? null : state.token,
        last_sync_started_at: null,
        last_sync_error: msg,
      };
      await persistAuthState(db, nextState);
      return {
        status: "degraded",
        reason: msg,
        synced_at: state.last_sync_at ?? new Date().toISOString(),
        token_reused: tokenReused,
        token_expires_at: nextState.expired_at,
        endpoints: {},
        hazard_zones_created: 0,
      };
    }
  })();

  globalHolder.__lokaaksesMagmaInflightSync = task;
  try {
    return await task;
  } finally {
    globalHolder.__lokaaksesMagmaInflightSync = null;
  }
}
