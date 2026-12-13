"use client";

import { useMemo, useState } from "react";
import { Construction, MapPin, RefreshCw, SlidersHorizontal } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { SkeletonLayout } from "./uistacks/skeleton";
import { StatCard } from "./uistacks/stat-card";
import { Switch } from "./uistacks/switch";
import { Attribution, DataGate, ModeControl, PageTitle, Panel } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { useResource } from "./use-resource";
import { FACILITY_LABEL, number, type FacilityType } from "@/lib/domain";
import { analyze, blockedEdges } from "@/lib/graph";

type PriorityRow = {
  rank: number;
  edge_id: number;
  population: number;
  villages: number;
  facilities: Record<FacilityType, number>;
  detour_m: number;
  village_ids: number[];
  incomplete_population: boolean;
};

type PriorityResponse = {
  available: boolean;
  needs_joint_opening: boolean;
  rows: PriorityRow[];
};

export function PrioritiesView() {
  const { data, analysis, mode } = useApp();
  const res = useResource<PriorityResponse>(`/api/analysis?kind=priority&mode=${mode}`);
  const [highlightEdge, setHighlightEdge] = useState<number | null>(null);
  const [simulatedOpen, setSimulatedOpen] = useState<number[]>([]);

  const confirmedEdges = data?.confirmed_edges ?? [];

  const whatIf = useMemo(() => {
    if (!data || !simulatedOpen.length) return null;
    const baseBlocked = blockedEdges(data, mode).blocked;
    const next = new Set(baseBlocked);
    for (const id of simulatedOpen) next.delete(id);
    return analyze(data, mode, next);
  }, [data, mode, simulatedOpen]);

  const edgeLabel = (id: number) => {
    const edge = data?.edges.find((e) => e.id === id);
    if (!edge) return `Ruas #${id}`;
    const reg = data?.regions.find((r) => r.id === edge.region_id)?.name;
    return `${edge.name ?? `Ruas #${edge.id}`}${reg ? ` · ${reg}` : ""}`;
  };

  function toggleSimulate(edgeId: number, opened: boolean) {
    setSimulatedOpen((prev) => (opened ? [...new Set([...prev, edgeId])] : prev.filter((id) => id !== edgeId)));
  }

  return (
    <>
      <PageTitle
        title="Prioritas pemulihan ruas"
        description="Rekomendasi urutan pembukaan ruas jalan terkonfirmasi putus secara greedy (hingga 5 ruas) berdasarkan pemulihan penduduk, desa, fasilitas vital, dan pengurangan jarak memutar."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ModeControl />
            <Button
              variant="secondary"
              size="lg"
              leadingIcon={<RefreshCw size={16} />}
              loading={res.loading}
              onClick={() => void res.reload()}
            >
              Hitung ulang
            </Button>
          </div>
        }
      />

      <DataGate>
        {res.data?.needs_joint_opening && (
          <div className="mb-5">
            <AlertBanner variant="warning" title="Memerlukan pembukaan bersama">
              Masih terdapat desa terisolasi yang baru dapat pulih apabila lebih dari satu ruas dibuka secara bersamaan. Gunakan simulasi What-If di bawah untuk menguji kombinasi pembukaan ruas.
            </AlertBanner>
          </div>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-5">
            <Panel className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Construction size={18} strokeWidth={1.5} /> Urutan prioritas pembukaan
                </h2>
                <Badge tone="neutral" size="sm">
                  Mode: {mode === "confirmed" ? "Terkonfirmasi" : "Perkiraan"}
                </Badge>
              </div>

              {res.loading && !res.data ? (
                <SkeletonLayout layout="list" rows={4} label="Menghitung prioritas pemulihan" />
              ) : res.error ? (
                <EmptyState
                  variant="error"
                  title="Prioritas pemulihan gagal dihitung"
                  description={res.error}
                  primaryAction={{ label: "Coba kembali", onClick: () => void res.reload(), loading: res.loading }}
                />
              ) : !res.data?.available ? (
                <EmptyState
                  size="sm"
                  title="Graf jalan belum siap"
                  description="Dataset jaringan jalan dan fasilitas vital aktif diperlukan sebelum prioritas dapat dihitung."
                />
              ) : !res.data.rows.length ? (
                <EmptyState
                  size="sm"
                  title="Tidak ada ruas prioritas saat ini"
                  description="Belum ada ruas terkonfirmasi putus yang berdampak pada keterisolasian atau jalur memutar desa."
                />
              ) : (
                <div className="divide-y divide-[var(--border-soft)]">
                  {res.data.rows.map((row) => {
                    const facBadges = (["HOSPITAL", "PUSKESMAS", "POSKO"] as FacilityType[]).filter(
                      (t) => row.facilities[t] > 0
                    );
                    const active = highlightEdge === row.edge_id;
                    return (
                      <div key={row.edge_id} className="space-y-2.5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--fg)] text-xs font-semibold text-[var(--surface)] tabular-nums">
                              #{row.rank}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-fg">{edgeLabel(row.edge_id)}</p>
                              <p className="text-xs text-fg-muted">
                                Memulihkan <strong className="text-fg tabular-nums">{number(row.villages)} desa</strong> · est.{" "}
                                <strong className="text-fg tabular-nums">{number(row.population)} jiwa</strong>
                                {row.incomplete_population ? " (sebagian data penduduk belum lengkap)" : ""}
                              </p>
                            </div>
                          </div>
                          <Button
                            variant={active ? "primary" : "secondary"}
                            size="sm"
                            leadingIcon={<MapPin size={14} />}
                            onClick={() => setHighlightEdge(active ? null : row.edge_id)}
                          >
                            {active ? "Disorot" : "Sorot ruas"}
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="success" size="sm">
                            Hemat memutar {(row.detour_m / 1000).toFixed(1)} km
                          </Badge>
                          {facBadges.map((t) => (
                            <Badge key={t} tone="accent" size="sm">
                              +{row.facilities[t]} {FACILITY_LABEL[t]} terhubung
                            </Badge>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            {confirmedEdges.length > 0 && (
              <Panel className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-semibold">
                      <SlidersHorizontal size={18} strokeWidth={1.5} /> Simulasi What-If pembukaan ruas
                    </h2>
                    <p className="mt-1 text-xs text-fg-muted">
                      Uji dampak pembukaan satu atau beberapa ruas terverifikasi tanpa mengubah status laporan nyata di database.
                    </p>
                  </div>
                  {simulatedOpen.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => setSimulatedOpen([])}>
                      Reset simulasi
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {confirmedEdges.map((edgeId) => (
                    <div key={edgeId} className="rounded-[12px] bg-subtle px-3.5 py-2.5">
                      <Switch
                        side="left"
                        checked={simulatedOpen.includes(edgeId)}
                        onCheckedChange={(checked) => toggleSimulate(edgeId, checked)}
                        label={edgeLabel(edgeId)}
                        description={simulatedOpen.includes(edgeId) ? "Disimulasikan terbuka" : "Saat ini terputus"}
                      />
                    </div>
                  ))}
                </div>

                {whatIf && analysis && (
                  <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3 sm:gap-3">
                    <StatCard
                      label="Terisolasi (simulasi)"
                      value={whatIf.summary.ISOLATED}
                      unit="desa"
                      format={number}
                      description={`sebelumnya ${number(analysis.summary.ISOLATED)}`}
                      dither={{ src: "/stat-dither.svg", color: "var(--danger)" }}
                    />
                    <StatCard
                      label="Terbatas (simulasi)"
                      value={whatIf.summary.DETOUR}
                      unit="desa"
                      format={number}
                      description={`sebelumnya ${number(analysis.summary.DETOUR)}`}
                      dither={{ src: "/stat-dither.svg", color: "var(--warning)" }}
                    />
                    <StatCard
                      label="Normal (simulasi)"
                      value={whatIf.summary.NORMAL}
                      unit="desa"
                      format={number}
                      description={`sebelumnya ${number(analysis.summary.NORMAL)}`}
                      dither={{ src: "/stat-dither.svg", color: "var(--success)" }}
                    />
                  </div>
                )}
              </Panel>
            )}
          </div>

          <div className="h-[52dvh] min-h-[360px] sm:h-[560px]">
            <MapView routeEdges={highlightEdge ? [highlightEdge] : simulatedOpen} />
          </div>
        </div>

        <div className="mt-5">
          <Attribution />
        </div>
      </DataGate>
    </>
  );
}
