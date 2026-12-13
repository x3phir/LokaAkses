#!/usr/bin/env node
/**
 * LokaAkses — Server-side MAGMA Open API v2 scheduled/manual sync CLI.
 *
 * Uses the exact same server sync core as Next.js (lib/magma-sync-core.ts):
 * - Caches and reuses the MAGMA Bearer token across runs (max 1 login/hour)
 * - Enforces >= 5s gap between every upstream request (strictly >= 3s rule)
 * - Never prints credentials or tokens to stdout/stderr
 *
 * Usage:
 *   npm run sync:magma
 *   npm run sync:magma -- --force
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build } from "esbuild";

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadDotEnv(path.resolve(process.cwd(), ".env.local"));

const force = process.argv.includes("--force");
const outFile = path.join(os.tmpdir(), `lokaakses-magma-sync-${Date.now()}.cjs`);

const entrySource = `
import { createClient } from "@supabase/supabase-js";
import { runMagmaSyncCore } from "./lib/magma-sync-core.ts";

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local.");
    process.exit(1);
  }
  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const result = await runMagmaSyncCore(db, {
    force: ${force ? "true" : "false"},
    minForceGapSec: 0,
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.status === "degraded") process.exit(2);
}

main().catch((err) => {
  console.error("MAGMA sync error:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
`;

try {
  await build({
    stdin: {
      contents: entrySource,
      resolveDir: process.cwd(),
      loader: "ts",
      sourcefile: "sync-magma-entry.ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: outFile,
  });
  execFileSync(process.execPath, [outFile], { stdio: "inherit", env: process.env });
} finally {
  if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
}
