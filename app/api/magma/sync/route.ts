import crypto from "node:crypto";
import { ApiError, authorize, endpoint, json } from "@/lib/api";
import { invalidateGraphCache } from "@/lib/data";
import { syncMagmaSnapshots } from "@/lib/magma-sync";

export const dynamic = "force-dynamic";

function isValidCronRequest(request: Request): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const provided = auth.slice("Bearer ".length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  return endpoint(async () => {
    if (!isValidCronRequest(request)) {
      throw new ApiError(401, "Otorisasi cron tidak valid.", "unauthorized");
    }
    const result = await syncMagmaSnapshots({ force: false }, invalidateGraphCache);
    return json(result, result.status === "degraded" ? 503 : 200);
  });
}

export async function POST(request: Request) {
  return endpoint(async () => {
    const isCron = isValidCronRequest(request);
    if (!isCron) {
      await authorize(request, true);
    }
    const result = await syncMagmaSnapshots(
      isCron ? { force: false } : { force: true, minForceGapSec: 60 },
      invalidateGraphCache
    );
    return json(result, result.status === "degraded" ? 503 : 200);
  });
}
