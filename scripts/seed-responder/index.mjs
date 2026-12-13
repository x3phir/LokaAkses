#!/usr/bin/env node
/**
 * Provision one initial field responder account.
 * Usage:
 *   npm.cmd run seed:responder -- --email relawan@instansi.id --name "Relawan Lapangan" --password "<min 12 chars>"
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const key = argv[i].slice(2);
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) args[key] = true;
    else { args[key] = value; i++; }
  }
  return args;
}

loadDotEnv(path.resolve(process.cwd(), ".env.local"));
const args = parseArgs(process.argv.slice(2));
const email = typeof args.email === "string" ? args.email.trim() : process.env.SEED_RESPONDER_EMAIL?.trim();
const displayName = typeof args.name === "string" ? args.name.trim() : process.env.SEED_RESPONDER_NAME?.trim() || "Relawan Lapangan";
const password = typeof args.password === "string" ? args.password : process.env.SEED_RESPONDER_PASSWORD;

if (!email || !email.includes("@")) throw new Error("--email (atau SEED_RESPONDER_EMAIL) wajib diisi dengan email valid.");
if (!password || password.length < 12) throw new Error("--password (atau SEED_RESPONDER_PASSWORD) wajib diisi minimal 12 karakter.");
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia.");

const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error || !created.data.user) throw new Error(`Gagal membuat pengguna Auth: ${created.error?.message ?? "unknown error"}`);

const userId = created.data.user.id;
const profile = await db.from("profiles").insert({
  id: userId,
  display_name: displayName,
  role: "responder",
  is_active: true,
  must_change_password: false,
});
if (profile.error) {
  await db.auth.admin.deleteUser(userId);
  throw new Error(`Gagal menyimpan profil relawan: ${profile.error.message}`);
}
const audit = await db.from("audit_logs").insert({ actor_id: userId, action: "responder.seed", entity_type: "profile", entity_id: userId });
if (audit.error) console.warn(`Peringatan: akun dibuat, tetapi audit log gagal dicatat: ${audit.error.message}`);
console.log(`Akun relawan berhasil dibuat: ${displayName} (${email})`);
