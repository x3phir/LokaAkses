#!/usr/bin/env node
/**
 * LokaAkses — Operator CLI to provision the initial coordinator account.
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from environment or .env.local.
 *
 * Usage:
 *   node scripts/seed-admin/index.mjs --email koordinator@instansi.id --name "Koordinator Posko" --password "<min 12 chars>"
 *   node scripts/seed-admin/index.mjs --email koordinator@instansi.id --password "<min 12 chars>" --reset-existing
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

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

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

loadDotEnv(path.resolve(process.cwd(), ".env.local"));

const args = parseArgs(process.argv.slice(2));
const email = typeof args.email === "string" ? args.email.trim() : process.env.SEED_ADMIN_EMAIL?.trim();
const displayName = typeof args.name === "string" ? args.name.trim() : process.env.SEED_ADMIN_NAME?.trim() || "Koordinator Posko";
const password = typeof args.password === "string" ? args.password : process.env.SEED_ADMIN_PASSWORD;
const mustChange = Boolean(args["must-change-password"]);
const resetExisting = Boolean(args["reset-existing"]);

if (!email || !email.includes("@")) {
  console.error("Error: --email (atau env SEED_ADMIN_EMAIL) wajib diisi dengan email valid.");
  process.exit(1);
}
if (!password || password.length < 12) {
  console.error("Error: --password (atau env SEED_ADMIN_PASSWORD) wajib diisi minimal 12 karakter.");
  process.exit(1);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error("Error: NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia di environment atau .env.local.");
  process.exit(1);
}

const db = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let userId;
let createdNew = false;
let existing = { data: { user: null }, error: null };
if (resetExisting) {
  const listed = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listed.error) existing.error = listed.error;
  else existing.data.user = listed.data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase()) ?? null;
}
if (existing.error) {
  console.error("Gagal mencari pengguna Auth:", existing.error.message);
  process.exit(1);
}
if (existing.data.user) {
  const updated = await db.auth.admin.updateUserById(existing.data.user.id, { password, email_confirm: true });
  if (updated.error) {
    console.error("Gagal mereset password koordinator:", updated.error.message);
    process.exit(1);
  }
  userId = existing.data.user.id;
} else {
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) {
    console.error("Gagal membuat pengguna Auth:", created.error?.message ?? "unknown error");
    process.exit(1);
  }
  userId = created.data.user.id;
  createdNew = true;
}
const profile = await db.from("profiles").upsert({
  id: userId,
  display_name: displayName,
  role: "admin",
  is_active: true,
  must_change_password: mustChange,
});

if (profile.error) {
  if (createdNew) await db.auth.admin.deleteUser(userId);
  console.error("Gagal menyimpan profil koordinator:", profile.error.message);
  process.exit(1);
}

const audit = await db.from("audit_logs").insert({
  actor_id: userId,
  action: "admin.seed",
  entity_type: "profile",
  entity_id: userId,
  detail_json: { must_change_password: mustChange },
});
if (audit.error) {
  console.warn("Peringatan: akun dibuat, tetapi audit log gagal dicatat:", audit.error.message);
}

console.log(`${existing.data.user ? "Password koordinator berhasil direset" : "Koordinator awal berhasil dibuat"}: ${displayName} (${email}) [id=${userId}]`);
