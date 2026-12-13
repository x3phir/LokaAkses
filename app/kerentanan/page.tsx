import { VulnerabilityView } from "@/components/vulnerability-view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ edge?: string }>;
}) {
  const params = await searchParams;
  const parsed = Number(params.edge);
  const initialInspectEdgeId = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  return <VulnerabilityView initialInspectEdgeId={initialInspectEdgeId} />;
}
