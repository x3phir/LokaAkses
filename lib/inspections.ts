import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  InspectionOutcome,
  InspectionRequest,
  ReportType,
  RoadReport,
} from "./domain";

const BUCKET = "magma-private";
const REQUESTS_KEY = "field-inspections-v1.json";
const OBSERVATIONS_KEY = "field-observations-v1.json";
const LOCAL_REQUESTS_FILE = ".inspections-cache.json";
const LOCAL_OBSERVATIONS_FILE = ".observations-cache.json";

export type StoredObservation = {
  id: string;
  client_uuid: string;
  region_id: number;
  reporter_id: string;
  reporter_name: string;
  report_type: "PASSABLE" | "UNABLE_TO_CHECK";
  status: "VERIFIED" | "PENDING" | "REJECTED" | "RESOLVED";
  description: string;
  latitude: number;
  longitude: number;
  photo_path: string | null;
  edge_id: number | null;
  inspection_id: string | null;
  inspection_outcome: InspectionOutcome;
  captured_at: string;
  created_at: string;
  review_note: string | null;
};

type GlobalInspectionStore = {
  __lokaaksesInspections?: InspectionRequest[] | null;
  __lokaaksesObservations?: StoredObservation[] | null;
  __lokaaksesInspectionBucketReady?: boolean;
};

const holder = globalThis as unknown as GlobalInspectionStore;

async function ensureBucket(db: SupabaseClient): Promise<boolean> {
  if (holder.__lokaaksesInspectionBucketReady) return true;
  try {
    const existing = await db.storage.getBucket(BUCKET);
    if (!existing.error && existing.data) {
      holder.__lokaaksesInspectionBucketReady = true;
      return true;
    }
    const created = await db.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: 2_097_152,
      allowedMimeTypes: ["application/json"],
    });
    if (!created.error || created.error.message.toLowerCase().includes("already exists")) {
      holder.__lokaaksesInspectionBucketReady = true;
      return true;
    }
  } catch {
    /* Fallback to local/memory cache */
  }
  return false;
}

async function readJsonList<T>(db: SupabaseClient, objectKey: string, localFile: string): Promise<T[]> {
  try {
    const ok = await ensureBucket(db);
    if (ok) {
      const dl = await db.storage.from(BUCKET).download(objectKey);
      if (!dl.error && dl.data) {
        const parsed = JSON.parse(await dl.data.text()) as unknown;
        if (Array.isArray(parsed)) return parsed as T[];
      }
    }
  } catch {
    /* Fall through */
  }

  try {
    const file = path.resolve(process.cwd(), localFile);
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
      if (Array.isArray(parsed)) return parsed as T[];
    }
  } catch {
    /* Ignore read-only fs */
  }

  return [];
}

async function writeJsonList<T>(db: SupabaseClient, objectKey: string, localFile: string, rows: T[]): Promise<void> {
  const payload = JSON.stringify(rows, null, 2);
  try {
    fs.writeFileSync(path.resolve(process.cwd(), localFile), payload, { encoding: "utf8", mode: 0o600 });
  } catch {
    /* Ignore read-only serverless fs */
  }

  try {
    const ok = await ensureBucket(db);
    if (!ok) return;
    await db.storage.from(BUCKET).upload(objectKey, Buffer.from(payload, "utf8"), {
      contentType: "application/json",
      upsert: true,
    });
  } catch {
    /* Memory & local cache still hold latest state */
  }
}

export async function listInspections(db: SupabaseClient): Promise<InspectionRequest[]> {
  const rows = await readJsonList<InspectionRequest>(db, REQUESTS_KEY, LOCAL_REQUESTS_FILE);
  if (rows.length > 0 || !holder.__lokaaksesInspections) {
    holder.__lokaaksesInspections = rows;
  }
  return [...(holder.__lokaaksesInspections ?? [])].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

export async function getInspection(db: SupabaseClient, id: string): Promise<InspectionRequest | null> {
  const rows = await listInspections(db);
  return rows.find((row) => row.id === id) ?? null;
}

export async function createInspection(
  db: SupabaseClient,
  input: Omit<
    InspectionRequest,
    | "id"
    | "status"
    | "created_at"
    | "completed_at"
    | "completed_by"
    | "completed_by_name"
    | "outcome"
    | "outcome_note"
    | "linked_report_id"
  >
): Promise<InspectionRequest> {
  const current = await listInspections(db);
  // Deduplicate active OPEN request for the exact same edge within 50m so coordinator double-click doesn't duplicate tasks
  const existingOpen = current.find(
    (r) =>
      r.status === "OPEN" &&
      r.edge_id === input.edge_id &&
      Math.abs(r.latitude - input.latitude) < 0.0005 &&
      Math.abs(r.longitude - input.longitude) < 0.0005
  );
  if (existingOpen) return existingOpen;

  const created: InspectionRequest = {
    ...input,
    id: crypto.randomUUID(),
    status: "OPEN",
    created_at: new Date().toISOString(),
    completed_at: null,
    completed_by: null,
    completed_by_name: null,
    outcome: null,
    outcome_note: null,
    linked_report_id: null,
  };
  const next = [created, ...current].slice(0, 500);
  holder.__lokaaksesInspections = next;
  await writeJsonList(db, REQUESTS_KEY, LOCAL_REQUESTS_FILE, next);
  return created;
}

export async function updateInspectionStatus(
  db: SupabaseClient,
  id: string,
  patch: Partial<
    Pick<
      InspectionRequest,
      | "status"
      | "completed_at"
      | "completed_by"
      | "completed_by_name"
      | "outcome"
      | "outcome_note"
      | "linked_report_id"
    >
  >
): Promise<InspectionRequest | null> {
  const current = await listInspections(db);
  const idx = current.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  const updated: InspectionRequest = { ...current[idx], ...patch };
  const next = [...current];
  next[idx] = updated;
  holder.__lokaaksesInspections = next;
  await writeJsonList(db, REQUESTS_KEY, LOCAL_REQUESTS_FILE, next);
  return updated;
}

export function outcomeFromReportType(reportType: ReportType): InspectionOutcome {
  if (reportType === "PASSABLE") return "PASSABLE";
  if (reportType === "UNABLE_TO_CHECK") return "UNABLE_TO_CHECK";
  return "BLOCKED";
}

export async function listObservations(db: SupabaseClient): Promise<StoredObservation[]> {
  const rows = await readJsonList<StoredObservation>(db, OBSERVATIONS_KEY, LOCAL_OBSERVATIONS_FILE);
  if (rows.length > 0 || !holder.__lokaaksesObservations) {
    holder.__lokaaksesObservations = rows;
  }
  return [...(holder.__lokaaksesObservations ?? [])].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

export async function recordObservation(
  db: SupabaseClient,
  input: Omit<StoredObservation, "id" | "created_at" | "status" | "review_note">
): Promise<StoredObservation> {
  const current = await listObservations(db);
  const existing = current.find((o) => o.client_uuid === input.client_uuid);
  if (existing) return existing;

  const created: StoredObservation = {
    ...input,
    id: crypto.randomUUID(),
    // PASSABLE and UNABLE_TO_CHECK do NOT block road edges on the public map;
    // PASSABLE is immediately recorded as a verified passable observation for ML/audit history,
    // while UNABLE_TO_CHECK stays PENDING so coordinator knows the road still needs checking.
    status: input.report_type === "PASSABLE" ? "VERIFIED" : "PENDING",
    created_at: new Date().toISOString(),
    review_note:
      input.report_type === "PASSABLE"
        ? "Pemeriksaan lapangan: kendaraan roda empat dapat melintas (tidak memblokir graf jalan)."
        : null,
  };
  const next = [created, ...current].slice(0, 1000);
  holder.__lokaaksesObservations = next;
  await writeJsonList(db, OBSERVATIONS_KEY, LOCAL_OBSERVATIONS_FILE, next);
  return created;
}

export async function reviewObservation(
  db: SupabaseClient,
  id: string,
  action: "VERIFIED" | "REJECTED" | "RESOLVED",
  edgeId: number | null,
  note: string
): Promise<StoredObservation | null> {
  const current = await listObservations(db);
  const idx = current.findIndex((o) => o.id === id);
  if (idx < 0) return null;
  const updated: StoredObservation = {
    ...current[idx],
    status: action,
    edge_id: edgeId ?? current[idx].edge_id,
    review_note: note || current[idx].review_note,
  };
  const next = [...current];
  next[idx] = updated;
  holder.__lokaaksesObservations = next;
  await writeJsonList(db, OBSERVATIONS_KEY, LOCAL_OBSERVATIONS_FILE, next);
  return updated;
}

export function observationToRoadReport(obs: StoredObservation): RoadReport {
  return {
    id: obs.id,
    client_uuid: obs.client_uuid,
    region_id: obs.region_id,
    reporter_id: obs.reporter_id,
    report_type: obs.report_type,
    status: obs.status,
    description: obs.description,
    latitude: obs.latitude,
    longitude: obs.longitude,
    photo_path: obs.photo_path,
    edge_id: obs.edge_id,
    captured_at: obs.captured_at,
    created_at: obs.created_at,
    review_note: obs.review_note,
    inspection_id: obs.inspection_id,
    inspection_outcome: obs.inspection_outcome,
  };
}
