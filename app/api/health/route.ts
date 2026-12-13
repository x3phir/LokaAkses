import { NextResponse } from "next/server";
import { isConfigured } from "@/lib/supabase/server";
import { isMagmaConfigured } from "@/lib/magma-sync";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "lokaakses-web",
      supabase_configured: isConfigured(),
      magma_adapter: isMagmaConfigured() ? "magma_v2_ready" : "unconfigured",
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
