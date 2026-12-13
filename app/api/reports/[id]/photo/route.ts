import { z } from "zod";
import { ApiError, authorize, checkDb, endpoint } from "@/lib/api";
import { listObservations } from "@/lib/inspections";
import { serverClient, serviceClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return endpoint(async () => {
    const profile = await authorize();
    const id = z.string().uuid().parse((await params).id);
    const db = await serverClient();
    const svc = serviceClient();

    const { data, error } = await db
      .from("road_reports")
      .select("photo_path, reporter_id")
      .eq("id", id)
      .maybeSingle();
    checkDb(error);

    // Road-report photos are private evidence. Never allow an authenticated
    // user to fetch another reporter's photo merely by knowing the UUID.
    if (data && profile.role !== "admin" && data.reporter_id !== profile.id) {
      throw new ApiError(403, "Anda tidak berwenang melihat foto laporan ini.", "forbidden");
    }

    let photoPath = data?.photo_path ?? null;
    if (!photoPath) {
      const obs = (await listObservations(svc)).find((o) => o.id === id);
      if (obs && (profile.role === "admin" || obs.reporter_id === profile.id)) {
        photoPath = obs.photo_path;
      }
    }

    if (!photoPath) throw new ApiError(404, "Foto tidak tersedia.");
    const photo = await svc.storage.from("report-photos").download(photoPath);
    checkDb(photo.error);
    return new Response(photo.data, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
