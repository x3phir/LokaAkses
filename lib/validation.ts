import { z } from "zod";
const coordinate = { latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180) };
export const reportSchema = z.object({
  client_uuid: z.string().uuid(),
  region_id: z.coerce.number().int().positive(),
  report_type: z.enum(["ROAD_BLOCKED", "BRIDGE_COLLAPSED", "PASSABLE", "UNABLE_TO_CHECK"]),
  description: z.string().trim().min(10, "Jelaskan kondisi akses minimal 10 karakter").max(500),
  captured_at: z.string().datetime().refine(v => Date.parse(v) <= Date.now() + 300_000, "Waktu laporan tidak boleh di masa depan"),
  edge_id: z.preprocess(v => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().int().positive().optional()),
  inspection_id: z.preprocess(v => (v === "" || v === null || v === undefined ? undefined : v), z.string().uuid().optional()),
  ...coordinate,
});
export const inspectionCreateSchema = z.object({
  region_id: z.coerce.number().int().positive(),
  edge_id: z.coerce.number().int().positive(),
  edge_name: z.string().trim().max(180).nullable().optional(),
  source_kind: z.enum(["CRITICAL_EDGE", "MAGMA_REPORT", "MANUAL"]).default("CRITICAL_EDGE"),
  source_ref: z.string().trim().max(120).nullable().optional(),
  magma_unsur: z.string().trim().max(80).nullable().optional(),
  affected_villages: z.coerce.number().int().min(0).default(0),
  affected_population: z.coerce.number().int().min(0).default(0),
  reason: z.string().trim().min(6, "Isi catatan alasan pemeriksaan minimal 6 karakter").max(500),
  ...coordinate,
});
export const inspectionActionSchema = z.object({
  action: z.enum(["CANCELLED", "REOPEN"]),
  note: z.string().trim().max(500).optional(),
});
export const facilitySchema = z.object({ id: z.number().int().positive().optional(), name: z.string().trim().min(3).max(150), region_id: z.coerce.number().int().positive(), type: z.enum(["HOSPITAL", "PUSKESMAS", "POSKO"]), is_active: z.boolean(), ...coordinate });
export const reviewSchema = z.object({ action: z.enum(["VERIFIED", "REJECTED", "RESOLVED"]), edge_id: z.coerce.number().int().positive().nullable(), note: z.string().trim().max(500) }).refine(v => v.action !== "REJECTED" || v.note.length > 0, "Catatan penolakan wajib diisi").refine(v => v.action !== "VERIFIED" || !!v.edge_id, "Pilih ruas jalan terlebih dahulu");
