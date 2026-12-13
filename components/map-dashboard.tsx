"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, MapPin, Users, Route, RefreshCw } from "lucide-react";
import { Input } from "./uistacks/input";
import { Button } from "./uistacks/button";
import { StatCard } from "./uistacks/stat-card";
import { EmptyState } from "./uistacks/empty-state";
import { Badge } from "./uistacks/badge";
import AnimatedList from "./ui/animated-list";
import { useApp } from "./providers";
import { Attribution, DataGate, ModeControl, Notice, PageTitle, Panel, Select, StatusBadge } from "./common";
import { MapView } from "./map-view";
import { FACILITY_LABEL, STATUS_LABEL, number, type AccessStatus, type Point } from "@/lib/domain";

const STATUS_RANK: Record<AccessStatus, number> = {
  ISOLATED: 0,
  DETOUR: 1,
  NORMAL: 2,
  UNKNOWN: 3,
};

export function MapDashboard({ villageId }: { villageId?: number }) {
  const { data, analysis, mode, setMode, profile, refresh, loading } = useApp();
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | undefined>(villageId);
  const [focus, setFocus] = useState<Point | null>(null);
  const [listFilter, setListFilter] = useState<"impacted" | "all">("impacted");

  const villages = useMemo(
    () => (analysis?.villages ?? []).filter((v) => !region || String(v.region_id) === region),
    [analysis, region]
  );

  const impactedVillages = useMemo(
    () =>
      villages
        .filter((v) => v.status === "ISOLATED" || v.status === "DETOUR")
        .sort(
          (a, b) =>
            STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
            (b.population_est ?? 0) - (a.population_est ?? 0)
        ),
    [villages]
  );

  const allVillages = useMemo(
    () => (data?.villages ?? []).filter((v) => !region || String(v.region_id) === region),
    [data, region]
  );

  const displayedList = listFilter === "impacted" ? impactedVillages : allVillages;

  const q = query.trim().toLocaleLowerCase("id-ID");
  const results =
    q.length >= 3
      ? [
          ...allVillages.map((v) => ({ ...v, kind: "village" as const })),
          ...(data?.facilities ?? [])
            .filter((f) => f.is_active && (!region || String(f.region_id) === region))
            .map((f) => ({ ...f, kind: "facility" as const })),
        ]
          .filter((v) => v.name.toLocaleLowerCase("id-ID").includes(q))
          .slice(0, 10)
      : [];

  const detail = analysis?.villages.find((v) => v.id === selected);
  const basic = data?.villages.find((v) => v.id === selected);
  const facility = data?.facilities.find((f) => f.id === detail?.facility_id);
  const suffix = mode === "estimated" ? " (perkiraan)" : "";

  return (
    <>
      <PageTitle
        title="Setiap akses, berarti."
        description="Pantau wilayah dan rumah sakit yang terdampak gangguan jalan. Peta difokuskan pada area terdampak agar cepat dan jelas untuk pengambilan keputusan posko."
        action={
          profile ? (
            <Link href="/relawan/lapor" className="link-button primary">
              Buat laporan <ArrowUpRight size={16} />
            </Link>
          ) : (
            <Badge tone="neutral">Koridor Cisarua · Akses publik</Badge>
          )
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-3 sm:mb-5 sm:flex sm:flex-wrap sm:items-end">
        <div className="relative min-w-0 sm:min-w-[230px] sm:flex-1">
          <Input
            label="Cari desa atau fasilitas"
            placeholder="Ketik minimal 3 huruf…"
            leadingIcon={<Search />}
            value={query}
            onValueChange={setQuery}
            size="lg"
          />
          {q.length >= 3 && (
            <div className="absolute inset-x-0 top-full z-[1100] mt-2 rounded-[14px] bg-surface p-2 shadow-[var(--shadow-overlay)]">
              {results.length ? (
                results.map((v) => (
                  <button
                    type="button"
                    key={`${v.kind}-${v.id}`}
                    onClick={() => {
                      setSelected(v.kind === "village" ? v.id : undefined);
                      setFocus(v);
                      setQuery("");
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-subtle"
                  >
                    <MapPin size={16} />
                    <span className="min-w-0 truncate">
                      <span className="truncate">{v.name}</span>
                      <small className="ml-2 text-fg-muted">
                        {v.kind === "village" ? "Desa" : "Fasilitas"}
                      </small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="p-3 text-sm text-fg-muted">Tidak ada hasil yang cocok.</p>
              )}
            </div>
          )}
        </div>
        <div className="min-w-0 sm:w-52">
          <Select label="Wilayah administratif" value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">Semua wilayah</option>
            {data?.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start">
          <ModeControl />
          <Button
            variant="secondary"
            size="lg"
            aria-label="Muat ulang data aplikasi"
            onClick={() => void refresh()}
            loading={loading}
          >
            <RefreshCw size={16} />
          </Button>
        </div>
      </div>

      <DataGate>
        {analysis?.available ? (
          <div className="mb-4 grid grid-cols-2 gap-2.5 sm:mb-5 sm:gap-3 xl:grid-cols-4">
            {(
              [
                ["ISOLATED", "Terisolasi total", "var(--danger)"],
                ["DETOUR", "Akses terbatas", "var(--warning)"],
                ["NORMAL", "Akses normal", "var(--success)"],
                ["UNKNOWN", "Tidak terhitung", "var(--fg-muted)"],
              ] as [AccessStatus, string, string][]
            ).map(([status, label, color]) => {
              const count = villages.filter((v) => v.status === status).length;
              const pct = villages.length > 0 ? (count / villages.length) * 100 : 0;
              return (
                <StatCard
                  key={status}
                  label={label + suffix}
                  value={count}
                  unit="desa"
                  format={number}
                  share={pct}
                  description="dari wilayah terpilih"
                  dither={{ src: "/stat-dither.svg", color }}
                />
              );
            })}
          </div>
        ) : (
          <div className="mb-5">
            <Notice>
              {analysis?.reason ?? "Dataset jaringan jalan belum tersedia."} Status desa belum dapat dihitung.
            </Notice>
          </div>
        )}
      </DataGate>

      <div className="grid gap-4 xl:min-h-[560px] xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="h-[58dvh] min-h-[360px] sm:h-[520px] xl:h-full xl:min-h-[560px]">
          <MapView
            selectedId={selected}
            regionId={region ? Number(region) : undefined}
            onSelect={(id) => {
              setSelected(id);
              setFocus(null);
            }}
            point={focus}
            routeEdges={detail?.route_edges}
          />
        </div>

        <Panel className="flex flex-col gap-4 xl:max-h-[680px] xl:overflow-auto">
          {basic ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="mb-1 text-xs text-fg-muted">Detail desa{suffix}</p>
                  <h2 className="text-xl font-semibold">{basic.name}</h2>
                  <p className="mt-1 text-xs text-fg-muted">
                    {data?.regions.find((r) => r.id === basic.region_id)?.name}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelected(undefined);
                    setFocus(null);
                  }}
                >
                  Tutup
                </Button>
              </div>
              {detail && <StatusBadge status={detail.status} />}
              <div className="rounded-[14px] bg-subtle p-4">
                <p className="flex items-center gap-2 text-xs text-fg-muted">
                  <Users size={15} />
                  Estimasi penduduk
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {basic.population_est === null ? "Belum tersedia" : number(basic.population_est)}{" "}
                  <span className="text-xs font-normal text-fg-muted">jiwa</span>
                </p>
              </div>
              {detail && (
                <>
                  <h3 className="text-sm font-medium">Fasilitas terdekat melalui jaringan</h3>
                  <p className="text-sm text-fg-muted">
                    {facility
                      ? `${facility.name} · ${FACILITY_LABEL[facility.type]}`
                      : "Belum terhubung ke fasilitas"}
                  </p>
                  <dl className="detail-list">
                    <div>
                      <dt>Jarak normal</dt>
                      <dd>{detail.baseline_m === null ? "—" : `${(detail.baseline_m / 1000).toFixed(1)} km`}</dd>
                    </div>
                    <div>
                      <dt>Jarak saat ini{suffix}</dt>
                      <dd>
                        {detail.current_m === null
                          ? "Tidak ada rute"
                          : `${(detail.current_m / 1000).toFixed(1)} km`}
                      </dd>
                    </div>
                    <div>
                      <dt>Tambahan jarak{suffix}</dt>
                      <dd>{detail.detour_m === null ? "—" : `${(detail.detour_m / 1000).toFixed(1)} km`}</dd>
                    </div>
                    <div>
                      <dt>Estimasi waktu{suffix}</dt>
                      <dd>
                        {detail.current_minutes === null ? "—" : `${number(detail.current_minutes)} menit`}
                      </dd>
                    </div>
                  </dl>
                  {detail.blocked_edges.length > 0 && (
                    <Notice>
                      Ruas pada jalur normal terblokir:{" "}
                      {detail.blocked_edges
                        .map((id) => data?.edges.find((e) => e.id === id)?.name ?? `#${id}`)
                        .join(", ")}
                      .
                    </Notice>
                  )}
                  <p className="text-xs leading-5 text-fg-muted">
                    Estimasi waktu memakai asumsi kecepatan jalan. Bukan navigasi evakuasi atau jaminan kondisi lapangan.
                  </p>
                </>
              )}
              {profile && (
                <Link href={`/relawan/rute?desa=${basic.id}`} className="link-button">
                  <Route size={16} />
                  Cari rute logistik
                </Link>
              )}
            </>
          ) : (
            <>
              {data?.impact_points && data.impact_points.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-fg">
                      Perkiraan titik jalan tertutup (DEM)
                    </p>
                    <Badge tone="warning">{data.impact_points.length} titik</Badge>
                  </div>
                  <AnimatedList
                    items={data.impact_points.map((ip) => ({
                      id: `${ip.event_id}-${ip.edge_id}`,
                      title: ip.edge_name ?? `Ruas #${ip.edge_id}`,
                      description: `${ip.distance_m} m${ip.delta_z_m !== null ? ` · Δz ${ip.delta_z_m} m` : ""}${ip.slope_deg !== null ? ` · lereng ${ip.slope_deg}°` : ""}`,
                      meta: (
                        <span className="font-semibold text-[var(--danger)]">
                          {Math.round(ip.score * 100)}%
                        </span>
                      ),
                      data: ip,
                    }))}
                    onItemSelect={(item) => {
                      const ip = item.data;
                      if (!ip) return;
                      setSelected(undefined);
                      setFocus({ latitude: ip.latitude, longitude: ip.longitude });
                    }}
                    animation="pop"
                    maxHeight={180}
                    radius={12}
                    gap={6}
                    stagger={0.04}
                    fadeSize={28}
                    showGradients
                    displayScrollbar={false}
                    selectOnHover
                    enableArrowNavigation
                  />
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-fg-muted">Fokus pantauan{suffix}</p>
                  <h2 className="mt-1 text-lg font-semibold">Area terdampak</h2>
                </div>
                <div className="flex gap-1 rounded-full bg-subtle p-0.5" role="group" aria-label="Filter daftar desa">
                  <Button
                    size="xs"
                    variant={listFilter === "impacted" ? "secondary" : "ghost"}
                    onClick={() => setListFilter("impacted")}
                  >
                    Terdampak ({impactedVillages.length})
                  </Button>
                  <Button
                    size="xs"
                    variant={listFilter === "all" ? "secondary" : "ghost"}
                    onClick={() => setListFilter("all")}
                  >
                    Semua
                  </Button>
                </div>
              </div>

              {displayedList.length ? (
                <div className="space-y-2">
                  <AnimatedList
                    items={displayedList.slice(0, 60).map((v) => {
                      const status = villages.find((r) => r.id === v.id)?.status;
                      return {
                        id: v.id,
                        title: v.name,
                        description: status ? STATUS_LABEL[status] : "Perhitungan belum tersedia",
                        meta: v.population_est !== null ? `${number(v.population_est)} jiwa` : undefined,
                        data: v,
                      };
                    })}
                    onItemSelect={(item) => {
                      const v = item.data;
                      if (!v) return;
                      setSelected(v.id);
                      setFocus(null);
                    }}
                    animation="pop"
                    maxHeight={420}
                    radius={12}
                    gap={6}
                    stagger={0.03}
                    fadeSize={40}
                    showGradients
                    displayScrollbar
                    selectOnHover
                    enableArrowNavigation
                  />
                  {displayedList.length > 60 && (
                    <p className="text-xs text-fg-muted">
                      Gunakan pencarian di atas untuk menemukan desa lainnya.
                    </p>
                  )}
                </div>
              ) : listFilter === "impacted" ? (
                <EmptyState
                  size="sm"
                  align="start"
                  title="Tidak ada wilayah terdampak"
                  description={
                    mode === "confirmed"
                      ? "Belum ada gangguan jalan terverifikasi pada mode Terkonfirmasi."
                      : "Tidak ada desa yang terisolasi atau memutar pada wilayah terpilih."
                  }
                  primaryAction={
                    mode === "confirmed" && (analysis?.hazard.length ?? 0) > 0
                      ? { label: "Lihat mode Perkiraan", onClick: () => setMode("estimated") }
                      : { label: "Lihat semua desa", onClick: () => setListFilter("all") }
                  }
                />
              ) : (
                <EmptyState
                  size="sm"
                  align="start"
                  title="Belum ada data desa"
                  description="Daftar akan tersedia setelah dataset wilayah dimuat."
                />
              )}
            </>
          )}
        </Panel>
      </div>

      <div className="mt-5">
        <Attribution />
      </div>
    </>
  );
}
