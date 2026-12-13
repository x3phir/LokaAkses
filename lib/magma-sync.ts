import "server-only";
import { serviceClient } from "./supabase/server";
import {
  getMagmaConfig,
  runMagmaSyncCore,
  type MagmaSyncOptions,
  type MagmaSyncResult,
} from "./magma-sync-core";

export { getMagmaConfig, type MagmaSyncOptions, type MagmaSyncResult };

export function isMagmaConfigured(): boolean {
  return getMagmaConfig().configured && Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Runs one throttled server-side MAGMA Open API v2 sync cycle.
 * Token is cached and reused across calls (max 1 login/hour); requests are spaced >= 5s apart.
 */
export async function syncMagmaSnapshots(
  options: MagmaSyncOptions = {},
  onUpdated?: () => void
): Promise<MagmaSyncResult> {
  if (!isMagmaConfigured()) {
    return {
      status: "skipped_unconfigured",
      reason: "Kredensial MAGMA atau service key Supabase belum tersedia di server.",
      synced_at: new Date().toISOString(),
      token_reused: false,
      token_expires_at: null,
      endpoints: {},
      hazard_zones_created: 0,
    };
  }
  const db = serviceClient();
  const result = await runMagmaSyncCore(db, options);
  if (result.status === "synced") {
    onUpdated?.();
  }
  return result;
}

let lastAutoCheckAt = 0;

/**
 * Non-blocking stale-while-revalidate background sync check triggered safely on graph loads.
 * Never blocks the user request and strictly obeys SYNC_INTERVAL_MIN (>= 15m default) + token cache.
 */
export function maybeTriggerBackgroundMagmaSync(
  latestSnapshotFetchedAt: string | null,
  onUpdated?: () => void
): void {
  if (!isMagmaConfigured()) return;
  const cfg = getMagmaConfig();
  const now = Date.now();

  // Fast in-memory gate before touching storage/network
  if (now - lastAutoCheckAt < Math.min(cfg.syncIntervalMs, 60_000)) return;
  if (latestSnapshotFetchedAt) {
    const age = now - Date.parse(latestSnapshotFetchedAt);
    if (Number.isFinite(age) && age < cfg.syncIntervalMs) {
      lastAutoCheckAt = now;
      return;
    }
  }

  lastAutoCheckAt = now;
  void syncMagmaSnapshots({ force: false }, onUpdated).catch(() => {
    /* Degraded mode: keep serving cached snapshots silently. */
  });
}
