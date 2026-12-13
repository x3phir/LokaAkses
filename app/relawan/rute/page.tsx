import { LogisticsRouteView } from "@/components/logistics-route-view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ desa?: string }>;
}) {
  const params = await searchParams;
  const parsed = Number(params.desa);
  const initialVillageId = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  return <LogisticsRouteView initialVillageId={initialVillageId} />;
}
