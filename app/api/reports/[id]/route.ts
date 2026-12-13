import { z } from "zod";
import { authorize, checkDb, endpoint, json } from "@/lib/api";
import { invalidateGraphCache } from "@/lib/data";
import { listObservations, reviewObservation } from "@/lib/inspections";
import { serverClient, serviceClient } from "@/lib/supabase/server";
import { reviewSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return endpoint(async () => {
    const actor = await authorize(request, true);
    const id = z.string().uuid().parse((await params).id);
    const payload = reviewSchema.parse(await request.json());
    const svc = serviceClient();

    // Check if the ID belongs to a non-blocking field observation (PASSABLE / UNABLE_TO_CHECK)
    const obs = (await listObservations(svc)).find((o) => o.id === id);
    if (obs) {
      await reviewObservation(svc, id, payload.action, payload.edge_id, payload.note);
      await svc.from("audit_logs").insert({
        actor_id: actor.id,
        action: `observation.${payload.action.toLowerCase()}`,
        entity_type: "road_observation",
        entity_id: id,
        detail_json: { previous: obs.status, edge_id: payload.edge_id },
      });
      return json({ ok: true });
    }

    const db = await serverClient();
    const { error } = await db.rpc("review_report", {
      report_id: id,
      new_status: payload.action,
      selected_edge: payload.edge_id,
      note: payload.note,
    });
    checkDb(error);
    invalidateGraphCache();
    return json({ ok: true });
  });
}
