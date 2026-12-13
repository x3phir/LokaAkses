import { authorize, endpoint, json } from "@/lib/api";
import { createInspection, listInspections } from "@/lib/inspections";
import { serviceClient } from "@/lib/supabase/server";
import { inspectionCreateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return endpoint(async () => {
    await authorize();
    const q = new URL(request.url).searchParams;
    const status = q.get("status");
    const regionId = q.get("regionId") ? Number(q.get("regionId")) : null;
    const edgeId = q.get("edgeId") ? Number(q.get("edgeId")) : null;

    const svc = serviceClient();
    const all = await listInspections(svc);
    const filtered = all.filter((item) => {
      if (status && status !== "ALL" && item.status !== status) return false;
      if (regionId && item.region_id !== regionId) return false;
      if (edgeId && item.edge_id !== edgeId) return false;
      return true;
    });

    return json({
      rows: filtered,
      counts: {
        OPEN: all.filter((r) => r.status === "OPEN").length,
        COMPLETED: all.filter((r) => r.status === "COMPLETED").length,
        CANCELLED: all.filter((r) => r.status === "CANCELLED").length,
      },
    });
  });
}

export async function POST(request: Request) {
  return endpoint(async () => {
    const actor = await authorize(request, true);
    const payload = inspectionCreateSchema.parse(await request.json());
    const svc = serviceClient();

    const created = await createInspection(svc, {
      region_id: payload.region_id,
      edge_id: payload.edge_id,
      edge_name: payload.edge_name ?? null,
      latitude: payload.latitude,
      longitude: payload.longitude,
      source_kind: payload.source_kind,
      source_ref: payload.source_ref ?? null,
      magma_unsur: payload.magma_unsur ?? null,
      affected_villages: payload.affected_villages,
      affected_population: payload.affected_population,
      reason: payload.reason,
      requested_by: actor.id,
      requested_by_name: actor.display_name,
    });

    await svc.from("audit_logs").insert({
      actor_id: actor.id,
      action: "inspection.request",
      entity_type: "field_inspection",
      entity_id: created.id,
      detail_json: {
        edge_id: created.edge_id,
        edge_name: created.edge_name,
        source_kind: created.source_kind,
        magma_unsur: created.magma_unsur,
      },
    });

    return json({ item: created }, 201);
  });
}
