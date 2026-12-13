import sharp from "sharp";
import { ApiError, authorize, checkDb, endpoint, json } from "@/lib/api";
import type { RoadReport } from "@/lib/domain";
import {
  listObservations,
  observationToRoadReport,
  outcomeFromReportType,
  recordObservation,
  getInspection,
  updateInspectionStatus,
} from "@/lib/inspections";
import { serverClient, serviceClient } from "@/lib/supabase/server";
import { reportSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET(request: Request) {
  return endpoint(async () => {
    const profile = await authorize();
    const q = new URL(request.url).searchParams;
    const page = Math.max(0, Number(q.get("page")) || 0);
    const scopeAll = q.get("scope") === "all" && profile.role === "admin";
    const status = q.get("status");
    const validStatus =
      status && ["PENDING", "VERIFIED", "REJECTED", "RESOLVED"].includes(status)
        ? status
        : null;

    const db = await serverClient();
    let query = db
      .from("road_reports")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(page * 50, page * 50 + 49);
    if (!scopeAll) query = query.eq("reporter_id", profile.id);
    if (validStatus) query = query.eq("status", validStatus);

    const { data, error, count } = await query;
    checkDb(error);

    const svc = serviceClient();
    const obsAll = await listObservations(svc);
    const obsFiltered = obsAll
      .filter((o) => {
        if (!scopeAll && o.reporter_id !== profile.id) return false;
        if (validStatus && o.status !== validStatus) return false;
        return true;
      })
      .map(observationToRoadReport);

    const dbRows = (data ?? []) as RoadReport[];
    if (page === 0 && obsFiltered.length > 0) {
      const merged = [...obsFiltered, ...dbRows]
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, 50);
      return json({
        rows: merged,
        total: (count ?? dbRows.length) + obsFiltered.length,
        page,
      });
    }

    return json({
      rows: dbRows,
      total: (count ?? dbRows.length) + obsFiltered.length,
      page,
    });
  });
}

export async function POST(request: Request) {
  return endpoint(async () => {
    const profile = await authorize(request);
    if (Number(request.headers.get("content-length")) > 6 * 1024 * 1024) {
      throw new ApiError(413, "Ukuran unggahan terlalu besar.");
    }

    const form = await request.formData();
    const payload = reportSchema.parse(Object.fromEntries(form));
    const svc = serviceClient();
    const db = await serverClient();

    // Field responders validate system-generated candidate tasks. A responder
    // may not create an unscoped road report that bypasses the MAGMA -> task
    // -> field validation flow. Coordinators retain a manual-report escape
    // hatch for exceptional cases.
    if (profile.role === "responder" && !payload.inspection_id) {
      throw new ApiError(400, "Pilih tugas pemeriksaan kandidat sebelum mengirim hasil lapangan.", "inspection_required");
    }

    const inspectionTask = payload.inspection_id
      ? await getInspection(svc, payload.inspection_id)
      : null;
    if (payload.inspection_id) {
      if (!inspectionTask) throw new ApiError(404, "Tugas pemeriksaan tidak ditemukan.", "not_found");
      if (inspectionTask.status !== "OPEN") {
        throw new ApiError(409, "Tugas pemeriksaan sudah tidak terbuka.", "inspection_closed");
      }
      if (inspectionTask.region_id !== payload.region_id || (inspectionTask.edge_id && payload.edge_id && inspectionTask.edge_id !== payload.edge_id)) {
        throw new ApiError(400, "Laporan tidak cocok dengan tugas pemeriksaan.", "inspection_mismatch");
      }
    }

    const isNonBlockingCheck =
      payload.report_type === "PASSABLE" || payload.report_type === "UNABLE_TO_CHECK";

    if (isNonBlockingCheck) {
      const existingObs = (await listObservations(svc)).find(
        (o) => o.client_uuid === payload.client_uuid
      );
      if (existingObs) {
        if (existingObs.reporter_id !== profile.id) {
          throw new ApiError(403, "Akses ditolak.");
        }
        return json({ id: existingObs.id });
      }
    } else {
      const existing = await db
        .from("road_reports")
        .select("id")
        .eq("client_uuid", payload.client_uuid)
        .eq("reporter_id", profile.id)
        .maybeSingle();
      checkDb(existing.error);
      if (existing.data) return json({ id: existing.data.id });
    }

    let photoPath: string | null = null;
    const file = form.get("photo");
    if (file instanceof File && file.size) {
      if (file.size > 5 * 1024 * 1024) throw new ApiError(400, "Foto maksimal 5 MB.");
      const buffer = Buffer.from(await file.arrayBuffer());
      let jpg: Buffer;
      try {
        const image = sharp(buffer, { limitInputPixels: 25_000_000, animated: false });
        const meta = await image.metadata();
        if (
          !meta.format ||
          !["jpeg", "png", "webp"].includes(meta.format) ||
          (meta.pages ?? 1) > 1
        ) {
          throw new Error("type");
        }
        jpg = await image
          .rotate()
          .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 82 })
          .toBuffer();
      } catch {
        throw new ApiError(
          400,
          "Foto harus berupa JPEG, PNG, atau WebP yang valid (maksimal 25 megapiksel)."
        );
      }
      photoPath = `${profile.id}/${payload.client_uuid}/${crypto.randomUUID()}.jpg`;
      const { error } = await svc.storage
        .from("report-photos")
        .upload(photoPath, jpg, { contentType: "image/jpeg", upsert: false });
      checkDb(error);
    }

    const outcome = outcomeFromReportType(payload.report_type);
    let createdReportId: string;

    if (isNonBlockingCheck) {
      const obs = await recordObservation(svc, {
        client_uuid: payload.client_uuid,
        region_id: payload.region_id,
        reporter_id: profile.id,
        reporter_name: profile.display_name,
        report_type: payload.report_type as "PASSABLE" | "UNABLE_TO_CHECK",
        description: payload.description,
        latitude: payload.latitude,
        longitude: payload.longitude,
        photo_path: photoPath,
        edge_id: payload.edge_id ?? null,
        inspection_id: payload.inspection_id ?? null,
        inspection_outcome: outcome,
        captured_at: payload.captured_at,
      });
      createdReportId = obs.id;

      await svc.from("audit_logs").insert({
        actor_id: profile.id,
        action:
          payload.report_type === "PASSABLE"
            ? "inspection.passable"
            : "inspection.unable_to_check",
        entity_type: "road_observation",
        entity_id: obs.id,
        detail_json: {
          edge_id: payload.edge_id ?? null,
          inspection_id: payload.inspection_id ?? null,
          outcome,
        },
      });
    } else {
      const rpcPayload = {
        client_uuid: payload.client_uuid,
        region_id: payload.region_id,
        report_type: payload.report_type,
        description: payload.description,
        latitude: payload.latitude,
        longitude: payload.longitude,
        captured_at: payload.captured_at,
        photo_path: photoPath,
      };
      const result = await db.rpc("submit_report", { payload: rpcPayload });
      if (result.error) {
        if (photoPath) await svc.storage.from("report-photos").remove([photoPath]);
        if (result.error.code === "23505") {
          const retry = await db
            .from("road_reports")
            .select("id")
            .eq("client_uuid", payload.client_uuid)
            .eq("reporter_id", profile.id)
            .maybeSingle();
          if (retry.data) return json({ id: retry.data.id });
        }
        checkDb(result.error);
      }
      createdReportId = String(result.data);
    }

    // If this report/inspection fulfills a requested field inspection task, update the task record
    if (payload.inspection_id) {
      await updateInspectionStatus(svc, payload.inspection_id, {
        status: outcome === "UNABLE_TO_CHECK" ? "OPEN" : "COMPLETED",
        completed_at: new Date().toISOString(),
        completed_by: profile.id,
        completed_by_name: profile.display_name,
        outcome,
        outcome_note: payload.description.slice(0, 500),
        linked_report_id: createdReportId,
      });
    }

    return json({ id: createdReportId, outcome }, 201);
  });
}
