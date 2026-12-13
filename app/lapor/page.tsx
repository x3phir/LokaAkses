import { requirePage } from "@/lib/auth";
import { ReportForm, type ReportFormInitial } from "@/components/report-form";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    task?: string;
    edge?: string;
    region?: string;
    lat?: string;
    lng?: string;
  }>;
}) {
  await requirePage();
  const params = await searchParams;
  const edgeNum = Number(params.edge);
  const regionNum = Number(params.region);
  const latNum = Number(params.lat);
  const lngNum = Number(params.lng);

  const initial: ReportFormInitial = {
    inspectionId: typeof params.task === "string" && params.task.trim() ? params.task.trim() : undefined,
    edgeId: Number.isSafeInteger(edgeNum) && edgeNum > 0 ? edgeNum : undefined,
    regionId: Number.isSafeInteger(regionNum) && regionNum > 0 ? regionNum : undefined,
    lat: Number.isFinite(latNum) && Math.abs(latNum) <= 90 && params.lat ? latNum : undefined,
    lng: Number.isFinite(lngNum) && Math.abs(lngNum) <= 180 && params.lng ? lngNum : undefined,
  };

  return <ReportForm initial={initial} />;
}
