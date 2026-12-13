import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { currentProfile } from "./auth";
import { isConfigured } from "./supabase/server";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code = "request_failed") { super(message); }
}
export function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } }); }
export async function endpoint(fn: () => Promise<Response>) {
  try { return await fn(); } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message, code: error.code }, error.status);
    if (error instanceof ZodError) return json({ error: error.issues.map(i => i.message).join(". "), code: "validation_error" }, 400);
    // Never expose Supabase errors, credentials, queries or raw payloads to clients.
    return json({ error: "Permintaan belum dapat diproses. Coba kembali atau hubungi koordinator.", code: "server_error" }, 500);
  }
}
export async function authorize(request?: Request, admin = false, allowPasswordChange = false) {
  if (request && request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (!origin || origin !== new URL(request.url).origin) throw new ApiError(403, "Asal permintaan tidak diizinkan.");
  }
  if (!isConfigured()) throw new ApiError(503, "Layanan akun belum terhubung ke Supabase.", "not_configured");
  const profile = await currentProfile();
  if (!profile) throw new ApiError(401, "Silakan masuk kembali.", "unauthorized");
  if (admin && profile.role !== "admin") throw new ApiError(403, "Halaman ini hanya untuk koordinator.", "forbidden");
  if (profile.must_change_password && !allowPasswordChange) throw new ApiError(403, "Ganti kata sandi sementara sebelum melanjutkan.", "password_change_required");
  return profile;
}
export function checkDb(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code === "23505") throw new ApiError(409, "Data sudah ada.");
  if (error.code === "P0001" || error.code === "23514" || error.code === "22P02") throw new ApiError(400, "Data atau perubahan status tidak valid. Muat ulang lalu periksa kembali isian.");
  if (error.code === "42501") throw new ApiError(403, "Akses ditolak.");
  throw error;
}
