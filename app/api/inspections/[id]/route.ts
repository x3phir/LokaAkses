import { z } from "zod";
import { ApiError, authorize, endpoint, json } from "@/lib/api";
import { updateInspectionStatus } from "@/lib/inspections";
import { serviceClient } from "@/lib/supabase/server";
import { inspectionActionSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return endpoint(async () => {
    const actor = await authorize(request, true);
    const id = z.string().uuid().parse((await params).id);
    const payload = inspectionActionSchema.parse(await request.json());
    const svc = serviceClient();

    const updated = await updateInspectionStatus(
      svc,
      id,
      payload.action === "CANCELLED"
        ? {
            status: "CANCELLED",
            completed_at: new Date().toISOString(),
            completed_by: actor.id,
            completed_by_name: actor.display_name,
            outcome_note: payload.note ?? "Permintaan pemeriksaan dibatalkan oleh koordinator.",
          }
        : {
            status: "OPEN",
            completed_at: null,
            completed_by: null,
            completed_by_name: null,
            outcome: null,
            outcome_note: payload.note ?? null,
            linked_report_id: null,
          }
    );

    if (!updated) {
      throw new ApiError(404, "Tugas pemeriksaan tidak ditemukan.", "not_found");
    }

    await svc.from("audit_logs").insert({
      actor_id: actor.id,
      action: payload.action === "CANCELLED" ? "inspection.cancel" : "inspection.reopen",
      entity_type: "field_inspection",
      entity_id: id,
      detail_json: { edge_id: updated.edge_id, status: updated.status },
    });

    return json({ item: updated });
  });
}
