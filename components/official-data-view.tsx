"use client";

import { useMemo, useRef, useState } from "react";
import {
  Activity,
  CloudDownload,
  Code2,
  Crosshair,
  Layers,
  MapPin,
  Mountain,
  RefreshCw,
  Route,
  Waves,
  X,
} from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge, type BadgeTone } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { Tabs } from "./uistacks/tabs";
import { Attribution, DataGate, PageTitle, Panel } from "./common";
import { CriticalEdgeInspector } from "./critical-edge-inspector";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { useResource } from "./use-resource";
import AnimatedList from "./ui/animated-list";
import { Modal } from "./modal";
import { message, request } from "@/lib/client";
import { DISCLAIMER, SOURCE, dateTime, freshness, number, type RoadEdge, type Snapshot } from "@/lib/domain";
import { nearestEdgesToPoint } from "@/lib/graph";
import {
  VOLCANO_LEVEL_LABEL,
  classifyGroundMovementReport,
  stripHtml,
  type MagmaEarthquakeSnapshotPayload,
  type MagmaGroundMovementItem,
  type MagmaGroundMovementSnapshotPayload,
  type MagmaVolcanoSnapshotPayload,
} from "@/lib/magma";

const ENDPOINT_META: Record<string, { label: string; description: string; endpoint: string }> = {
  volcano_status: {
    label: "Aktivitas Gunung Api",
    description: "Status aktivitas dan laporan VAR (Volcano Activity Report) resmi PVMBG melalui MAGMA Open API v2.",
    endpoint: "GET /api/v2/volcano/list/status-date & /api/v2/volcano/var",
  },
  ground_movement: {
    label: "Gerakan Tanah",
    description: "Tanggapan kejadian gerakan tanah dan tingkat kerentanan resmi dari PVMBG.",
    endpoint: "GET /api/v2/ground-movement/filter?province_id=32",
  },
  earthquake: {
    label: "Gempa Bumi",
    description: "Kajian geologi kejadian gempa bumi dan potensi tsunami dari MAGMA Indonesia.",
    endpoint: "GET /api/v2/earthquake-tsunami",
  },
};

function volcanoTone(level: number): BadgeTone {
  if (level >= 4) return "danger";
  if (level === 3) return "danger";
  if (level === 2) return "warning";
  return "success";
}

function NearbyRoadsExplorer({
  report,
  criticalByEdgeId,
  onInspectEdge,
  onClose,
}: {
  report: MagmaGroundMovementItem;
  criticalByEdgeId: Map<number, { villages: string[]; population: number }>;
  onInspectEdge: (edgeId: number, candidateIds: number[], report: MagmaGroundMovementItem) => void;
  onClose: () => void;
}) {
  const { data } = useApp();
  const [radiusM, setRadiusM] = useState(1200);
  const [focusedEdgeId, setFocusedEdgeId] = useState<number | null>(null);

  const nearby = useMemo(() => {
    if (!data?.edges.length) return [];
    const origin = { latitude: report.latitude, longitude: report.longitude };
    const candidates = nearestEdgesToPoint(origin, data.edges, 30);
    const within = candidates.filter((c) => c.distance <= radiusM);
    const base = within.length > 0 ? within : candidates.slice(0, 6);
    // Prioritize critical single-access roads when distances are comparable, otherwise sort by closest distance
    return base.slice(0, 10).map((item) => ({
      ...item,
      critical: criticalByEdgeId.get(item.edge.id) ?? null,
    }));
  }, [data, report.latitude, report.longitude, radiusM, criticalByEdgeId]);

  const previewEdges = useMemo(
    () => (focusedEdgeId ? [focusedEdgeId] : nearby.slice(0, 5).map((n) => n.edge.id)),
    [focusedEdgeId, nearby]
  );

  const candidateIds = useMemo(() => nearby.map((n) => n.edge.id), [nearby]);
  const regionName = (edge: RoadEdge) =>
    data?.regions.find((r) => r.id === edge.region_id)?.name ?? `Wilayah #${edge.region_id}`;

  return (
    <div className="space-y-4 rounded-[18px] bg-subtle p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning" size="md">
              Ruas di Sekitar Laporan MAGMA
            </Badge>
            <span className="font-mono text-xs tabular-nums text-fg-muted">
              ({report.latitude.toFixed(4)}, {report.longitude.toFixed(4)})
            </span>
          </div>
          <h3 className="mt-1 text-base font-semibold text-fg">{report.judul}</h3>
          <p className="mt-0.5 text-xs text-fg-muted">
            Daftar ruas jaringan Koridor Cisarua terdekat dari koordinat laporan. Pilih satu ruas untuk memeriksa kondisi geologi titik & konsekuensi akses desa, atau menugaskan relawan.
          </p>
        </div>
        <Button variant="ghost" size="xs" onClick={onClose} aria-label="Tutup daftar ruas sekitar">
          <X size={15} /> Tutup
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium text-fg-muted">Radius telusur:</span>
        {[500, 1200, 2500].map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRadiusM(r)}
            className={`rounded-full px-3 py-1 font-medium transition ${
              radiusM === r
                ? "bg-[var(--select)] text-[var(--inverse-fg)]"
                : "bg-surface text-fg-muted hover:text-fg"
            }`}
          >
            ≤ {(r / 1000).toLocaleString("id-ID")} km
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-[340px]">
          <MapView
            point={{ latitude: report.latitude, longitude: report.longitude }}
            routeEdges={previewEdges}
          />
        </div>

        <div className="space-y-2">
          {!nearby.length ? (
            <EmptyState
              size="sm"
              title="Tidak ada ruas jalan terdekat"
              description="Koordinat laporan berada di luar jangkauan jaringan jalan Koridor Cisarua yang termuat."
            />
          ) : (
            <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
              {nearby.map(({ edge, distance, critical }) => {
                const isFocused = focusedEdgeId === edge.id;
                return (
                  <div
                    key={edge.id}
                    onMouseEnter={() => setFocusedEdgeId(edge.id)}
                    onMouseLeave={() => setFocusedEdgeId(null)}
                    className={`space-y-2 rounded-[14px] bg-surface p-3 transition ${
                      isFocused ? "ring-1 ring-[var(--select)]" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-fg">
                          {edge.name ?? `Ruas #${edge.id}`}
                        </p>
                        <p className="text-[11px] text-fg-muted">
                          {regionName(edge)} · {edge.highway_type} · panjang {number(edge.length_m)} m
                        </p>
                      </div>
                      <Badge tone={distance <= 500 ? "danger" : "neutral"} size="sm">
                        ~{number(distance)} m
                      </Badge>
                    </div>

                    {critical ? (
                      <div className="rounded-[10px] bg-danger-soft px-2.5 py-1.5 text-[11px] text-danger-text">
                        <strong>Ruas kritis (akses tunggal):</strong> {critical.villages.slice(0, 2).join(", ")}
                        {critical.villages.length > 2 ? ` +${critical.villages.length - 2} desa` : ""} (~
                        {number(critical.population)} jiwa)
                      </div>
                    ) : (
                      <p className="text-[11px] text-fg-muted">
                        Memiliki jalur alternatif pada kondisi jaringan normal.
                      </p>
                    )}

                    <div className="flex justify-end">
                      <Button
                        variant={critical ? "primary" : "secondary"}
                        size="xs"
                        leadingIcon={<Crosshair size={12} />}
                        onClick={() => onInspectEdge(edge.id, candidateIds, report)}
                      >
                        Periksa ruas & dampak
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function VolcanoCards({ payload }: { payload: MagmaVolcanoSnapshotPayload }) {
  const items = Array.isArray(payload.data) ? payload.data : [];
  const groups = Array.isArray(payload.status_summary?.latest) ? payload.status_summary.latest : [];
  const [selected, setSelected] = useState<string | null>(null);
  const active = selected ? items.find((item) => `${item.gunung_api.code}-${item.laporan_terakhir.noticenumber}` === selected) : undefined;

  return (
    <div className="space-y-4">
      {groups.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <Badge key={g.level} tone={volcanoTone(g.level)} size="md">
              {g.status} · {g.jumlah} gunung
            </Badge>
          ))}
        </div>
      )}

      {items.length > 0 && (<>
        <AnimatedList
          items={items.map((item) => ({
            id: `${item.gunung_api.code}-${item.laporan_terakhir.noticenumber}`,
            title: item.gunung_api.nama,
            description: `Kode ${item.gunung_api.code} · ${item.gunung_api.elevation} mdpl`,
            meta: `Level ${item.gunung_api.status}`,
            badge: <Badge tone={volcanoTone(item.gunung_api.status)} size="sm">{VOLCANO_LEVEL_LABEL[item.gunung_api.status] ?? `Level ${item.gunung_api.status}`}</Badge>,
            data: item,
          }))}
          selectedIndex={items.findIndex((item) => `${item.gunung_api.code}-${item.laporan_terakhir.noticenumber}` === selected)}
          onItemSelect={(item) => setSelected(String(item.id))}
          animation="pop" maxHeight={360} radius={14} gap={8} stagger={0.03}
          showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
        />
        {active && <Modal open={!!active} title={active.gunung_api.nama} onClose={() => setSelected(null)} size="md">
          <div className="rounded-[16px] bg-subtle p-4">
          {[active].map((item) => (
            <article
              key={`${item.gunung_api.code}-${item.laporan_terakhir.noticenumber}`}
              className="space-y-3 rounded-[16px] bg-subtle p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-fg-muted">
                    Kode PVMBG: {item.gunung_api.code} · {item.gunung_api.elevation} mdpl
                  </p>
                  <h3 className="mt-0.5 text-base font-semibold text-fg">{item.gunung_api.nama}</h3>
                </div>
                <Badge tone={volcanoTone(item.gunung_api.status)} size="md">
                  {VOLCANO_LEVEL_LABEL[item.gunung_api.status] ?? `Level ${item.gunung_api.status}`}
                </Badge>
              </div>

              <p className="text-xs leading-5 text-fg-muted">{item.gunung_api.deskripsi}</p>

              <div className="space-y-1.5 rounded-[12px] bg-surface p-3 text-xs leading-5">
                <p className="font-medium text-fg">
                  Laporan VAR #{item.laporan_terakhir.noticenumber} · {item.laporan_terakhir.tanggal}
                </p>
                {item.laporan_terakhir.visual?.deskripsi ? (
                  <p className="text-fg-muted">
                    <strong className="text-fg">Visual:</strong> {stripHtml(item.laporan_terakhir.visual.deskripsi)}
                  </p>
                ) : null}
                {item.laporan_terakhir.gempa?.deskripsi?.length ? (
                  <p className="text-fg-muted">
                    <strong className="text-fg">Kegempaan:</strong>{" "}
                    {item.laporan_terakhir.gempa.deskripsi.join(" ")}
                  </p>
                ) : null}
                {item.laporan_terakhir.rekomendasi ? (
                  <p className="text-fg-muted">
                    <strong className="text-fg">Rekomendasi:</strong> {stripHtml(item.laporan_terakhir.rekomendasi)}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
          </div>
        </Modal>}
      </>
      )}
    </div>
  );
}

function GroundMovementCards({
  payload,
  criticalByEdgeId,
  onInspectEdge,
}: {
  payload: MagmaGroundMovementSnapshotPayload;
  criticalByEdgeId: Map<number, { villages: string[]; population: number }>;
  onInspectEdge: (edgeId: number, candidateIds: number[], report: MagmaGroundMovementItem) => void;
}) {
  const items = Array.isArray(payload.data) ? payload.data : [];
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);

  if (!items.length) return null;

  return (
    <div className="space-y-3">
      <AnimatedList
        items={items.map((item) => ({
          id: item.id,
          title: item.judul,
          description: [item.kelurahan, item.kecamatan && `Kec. ${item.kecamatan}`, item.kabupaten_kota].filter(Boolean).join(" · ") || "Lokasi tidak tercantum",
          meta: item.local_datetime,
          badge: <Badge tone="warning" size="sm">{item.kerentanan ? stripHtml(item.kerentanan).slice(0, 28) : "Gerakan tanah"}</Badge>,
          data: item,
        }))}
        selectedIndex={Math.max(0, items.findIndex((item) => item.id === expandedReportId))}
        onItemSelect={(item) => setExpandedReportId(item.data?.id ?? null)}
        animation="pop" maxHeight={380} radius={14} gap={8} stagger={0.03}
        showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
      />
      {items.filter((item) => item.id === expandedReportId).map((item) => {
        const locationParts = [
          item.kelurahan,
          item.kecamatan ? `Kec. ${item.kecamatan}` : null,
          item.kabupaten_kota,
        ].filter(Boolean);
        const classification = classifyGroundMovementReport(item);
        const isExpanded = expandedReportId === item.id;

        return (
          <Modal key={item.id} open={!!expandedReportId} title={item.judul} onClose={() => setExpandedReportId(null)} size="lg">
          <article className="space-y-2.5 rounded-[16px] bg-subtle p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold leading-6 text-fg">{item.judul}</h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  {locationParts.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} /> {locationParts.join(", ")}
                    </span>
                  )}
                  {classification.hasCoords && (
                    <span className="font-mono tabular-nums">
                      ({item.latitude.toFixed(4)}, {item.longitude.toFixed(4)})
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {classification.isSurveyOnly && (
                  <Badge tone="neutral" size="sm">
                    Kajian lahan relokasi
                  </Badge>
                )}
                {!classification.hasCoords && (
                  <Badge tone="neutral" size="sm">
                    Tanpa koordinat titik
                  </Badge>
                )}
                <Badge tone="warning" size="sm">
                  {item.local_datetime} {item.time_zone}
                </Badge>
              </div>
            </div>

            {item.deskripsi && <p className="text-xs leading-5 text-fg">{stripHtml(item.deskripsi)}</p>}
            {item.kerentanan && (
              <p className="rounded-[10px] bg-surface p-2.5 text-xs leading-5 text-fg-muted">
                <strong className="text-fg">Kerentanan:</strong> {stripHtml(item.kerentanan)}
              </p>
            )}
            <p className="rounded-[10px] bg-surface p-2.5 text-xs leading-5 text-fg-muted">
              <strong className="text-fg">Rekomendasi PVMBG:</strong>{" "}
              {item.rekomendasi ? stripHtml(item.rekomendasi) : "Masih dalam evaluasi tim lapangan PVMBG."}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {classification.canInspectNearby ? (
                <Button
                  variant={isExpanded ? "primary" : "secondary"}
                  size="sm"
                  leadingIcon={<Route size={14} />}
                  onClick={() => setExpandedReportId(isExpanded ? null : item.id)}
                >
                  {isExpanded ? "Tutup ruas di sekitar laporan" : "Lihat ruas di sekitar laporan"}
                </Button>
              ) : (
                <span className="text-xs text-fg-muted">{classification.reason}</span>
              )}
            </div>

            {isExpanded && classification.canInspectNearby && (
              <div className="border-t border-[var(--border-soft)] pt-3">
                <NearbyRoadsExplorer
                  report={item}
                  criticalByEdgeId={criticalByEdgeId}
                  onInspectEdge={onInspectEdge}
                  onClose={() => setExpandedReportId(null)}
                />
              </div>
            )}
          </article>
          </Modal>
        );
      })}
    </div>
  );
}

function EarthquakeCards({ payload }: { payload: MagmaEarthquakeSnapshotPayload }) {
  const items = Array.isArray(payload.data) ? payload.data : [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!items.length) return null;

  return (
    <div className="space-y-3">
      <AnimatedList
        items={items.map((item) => ({
          id: item.id,
          title: item.judul,
          description: `${item.kota_terdekat ?? item.lokasi} · ${item.local_datetime}`,
          meta: `M ${item.magnitude}`,
          badge: <Badge tone={item.magnitude >= 5 ? "danger" : "warning"} size="sm">M {item.magnitude}</Badge>,
          data: item,
        }))}
        selectedIndex={Math.max(0, items.findIndex((item) => item.id === selectedId))}
        onItemSelect={(item) => setSelectedId(item.data?.id ?? null)}
        animation="pop" maxHeight={360} radius={14} gap={8} stagger={0.03}
        showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
      />
      {items.filter((item) => item.id === selectedId).map((item) => (
        <Modal key={item.id} open={!!selectedId} title={item.judul} onClose={() => setSelectedId(null)} size="md">
        <article className="space-y-2.5 rounded-[16px] bg-subtle p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-fg">{item.judul}</h3>
              <p className="mt-0.5 text-xs text-fg-muted">
                {[item.kota_terdekat ?? item.lokasi, `${item.local_datetime} ${item.time_zone}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={item.magnitude >= 5 ? "danger" : "warning"} size="md">
                M {item.magnitude}
              </Badge>
              <Badge tone="neutral" size="md">
                Kedalaman {item.kedalaman} km
              </Badge>
              <Badge tone={item.berpotensi_tsunami ? "danger" : "success"} size="md">
                {item.berpotensi_tsunami ? "Berpotensi tsunami" : "Tidak berpotensi tsunami"}
              </Badge>
            </div>
          </div>

          {item.intensitas && (
            <p className="text-xs text-fg-muted">
              Intensitas dirasakan: <strong className="text-fg">{item.intensitas}</strong>
            </p>
          )}
          {item.deskripsi && <p className="text-xs leading-5 text-fg">{stripHtml(item.deskripsi)}</p>}
          {item.rekomendasi && (
            <p className="rounded-[10px] bg-surface p-2.5 text-xs leading-5 text-fg-muted">
              <strong className="text-fg">Rekomendasi:</strong> {stripHtml(item.rekomendasi)}
            </p>
          )}
        </article>
        </Modal>
      ))}
    </div>
  );
}

function SnapshotBody({
  snapshot,
  now,
  criticalByEdgeId,
  onInspectEdge,
}: {
  snapshot: Snapshot | undefined;
  now: number;
  criticalByEdgeId: Map<number, { villages: string[]; population: number }>;
  onInspectEdge: (edgeId: number, candidateIds: number[], report: MagmaGroundMovementItem) => void;
}) {
  const [showRaw, setShowRaw] = useState(false);

  if (!snapshot) {
    return (
      <EmptyState
        size="sm"
        title="Belum ada snapshot tersimpan"
        description="Snapshot MAGMA Open API v2 akan tampil setelah siklus sinkronisasi server berjalan."
      />
    );
  }

  const state = freshness(snapshot, now);
  const rawObj = snapshot.payload_json as Record<string, unknown> | null;
  const isSimulation = Boolean(rawObj && rawObj._simulation);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 text-xs text-fg-muted">
          <p>
            Sumber: <strong className="text-fg">{SOURCE}</strong>{" "}
            <span className="font-mono text-[11px]">({ENDPOINT_META[snapshot.endpoint_key]?.endpoint})</span>
          </p>
          <p>
            Pembaruan sumber:{" "}
            <strong className="text-fg">
              {snapshot.source_updated_at ? dateTime(snapshot.source_updated_at) : "Tidak tercantum pada sumber"}
            </strong>
          </p>
          <p>
            Diambil server: <strong className="text-fg">{dateTime(snapshot.fetched_at)}</strong> · Berlaku hingga:{" "}
            <strong className="text-fg">{dateTime(snapshot.expires_at)}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSimulation && (
            <Badge tone="warning" size="md">
              Data Simulasi (Struktur MAGMA v2)
            </Badge>
          )}
          <Badge tone={state.expired ? "danger" : state.stale ? "warning" : "success"} dot size="md">
            {state.expired ? "Kedaluwarsa" : state.stale ? "Data tidak terkini" : "Aktif"}
          </Badge>
        </div>
      </div>

      {state.expired && (
        <AlertBanner variant="danger" title="Snapshot telah kedaluwarsa">
          Data ini melewati batas kesegaran 6 jam atau waktu kedaluwarsa. Zona bahaya terkait tidak digunakan pada mode perkiraan konektivitas.
        </AlertBanner>
      )}
      {!state.expired && state.stale && (
        <AlertBanner variant="warning" title="Data tidak terkini">
          Snapshot terakhir diambil lebih dari 30 menit lalu. Periksa langsung kanal resmi MAGMA Indonesia untuk informasi terbaru.
        </AlertBanner>
      )}

      {snapshot.endpoint_key === "volcano_status" && rawObj && (
        <VolcanoCards payload={rawObj as unknown as MagmaVolcanoSnapshotPayload} />
      )}
      {snapshot.endpoint_key === "ground_movement" && rawObj && (
        <GroundMovementCards
          payload={rawObj as unknown as MagmaGroundMovementSnapshotPayload}
          criticalByEdgeId={criticalByEdgeId}
          onInspectEdge={onInspectEdge}
        />
      )}
      {snapshot.endpoint_key === "earthquake" && rawObj && (
        <EarthquakeCards payload={rawObj as unknown as MagmaEarthquakeSnapshotPayload} />
      )}

      <div className="pt-1">
        <Button
          variant="ghost"
          size="sm"
          leadingIcon={<Code2 size={15} />}
          onClick={() => setShowRaw((v) => !v)}
        >
          {showRaw ? "Sembunyikan JSON mentah" : "Lihat JSON mentah (verbatim MAGMA v2)"}
        </Button>
        {showRaw && (
          <pre className="mt-2 max-h-[420px] overflow-auto rounded-[14px] bg-subtle p-4 font-mono text-xs leading-5 text-fg">
            {JSON.stringify(snapshot.payload_json, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

type VulnerabilitySummary = {
  available: boolean;
  villages: {
    id: number;
    name: string;
    population_est: number | null;
    critical_edges: number[];
  }[];
};

export function OfficialDataView() {
  const { profile, data, now, loading, refresh } = useApp();
  const vulnRes = useResource<VulnerabilitySummary>("/api/analysis?kind=vulnerability");
  const [tab, setTab] = useState("ground_movement");
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{ tone: "info" | "warning" | "danger"; text: string } | null>(null);
  const [inspectedFromReport, setInspectedFromReport] = useState<{
    edgeId: number;
    candidateIds: number[];
    reportId: string;
    reportTitle: string;
  } | null>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);

  const isCoordinator = profile?.role === "admin" && !profile.must_change_password;
  const snapshots = data?.snapshots ?? [];
  const hazards = data?.hazards ?? [];
  const findSnapshot = (key: string) => snapshots.find((s) => s.endpoint_key === key);

  const criticalByEdgeId = useMemo(() => {
    const map = new Map<number, { villages: string[]; population: number }>();
    for (const v of vulnRes.data?.villages ?? []) {
      for (const eid of v.critical_edges) {
        const prev = map.get(eid) ?? { villages: [], population: 0 };
        prev.villages.push(v.name);
        prev.population += v.population_est ?? 0;
        map.set(eid, prev);
      }
    }
    return map;
  }, [vulnRes.data]);

  function handleInspectEdge(
    edgeId: number,
    candidateIds: number[],
    report: MagmaGroundMovementItem
  ) {
    setInspectedFromReport({
      edgeId,
      candidateIds,
      reportId: report.id,
      reportTitle: report.judul.slice(0, 80),
    });
    requestAnimationFrame(() => {
      inspectorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function handleMagmaSync() {
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await request<{
        status: string;
        reason?: string;
        token_reused?: boolean;
      }>("/api/magma/sync", { method: "POST" });
      if (res.status === "synced") {
        setSyncNotice({
          tone: "info",
          text: `Sinkronisasi MAGMA selesai (${res.token_reused ? "token cache digunakan kembali" : "sesi token baru disimpan"}).`,
        });
        await refresh();
      } else {
        setSyncNotice({
          tone: "warning",
          text: res.reason ?? "Sinkronisasi dilewati sesuai batas cache server.",
        });
      }
    } catch (err) {
      setSyncNotice({ tone: "danger", text: message(err) });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <>
      <PageTitle
        title="Data resmi MAGMA Indonesia"
        description="Salinan verbatim data kebencanaan PVMBG mengikuti kontrak MAGMA Open API v2. Untuk laporan gerakan tanah dengan lokasi kejadian yang jelas, posko dapat menelusuri ruas jalan sekitar yang layak diperiksa."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {isCoordinator && (
              <Button
                variant="primary"
                size="lg"
                leadingIcon={<CloudDownload size={16} />}
                loading={syncing}
                onClick={() => void handleMagmaSync()}
              >
                Sinkronkan MAGMA
              </Button>
            )}
            <Button
              variant="secondary"
              size="lg"
              leadingIcon={<RefreshCw size={16} />}
              loading={loading}
              onClick={() => void refresh()}
            >
              Perbarui tampilan
            </Button>
          </div>
        }
      />

      {syncNotice && (
        <div className="mb-4">
          <AlertBanner variant={syncNotice.tone} title="Status sinkronisasi server">
            {syncNotice.text}
          </AlertBanner>
        </div>
      )}

      <div className="mb-5">
        <AlertBanner variant="warning" title={DISCLAIMER}>
          Informasi di bawah ini mengikuti struktur resmi {SOURCE}. LokaAkses tidak mengubah istilah tingkat aktivitas resmi maupun menerbitkan peringatan dini.
        </AlertBanner>
      </div>

      <DataGate>
        {inspectedFromReport && (
          <div ref={inspectorRef} className="mb-5 scroll-mt-4">
            <CriticalEdgeInspector
              initialEdgeId={inspectedFromReport.edgeId}
              candidateEdgeIds={inspectedFromReport.candidateIds}
              sourceKind="MAGMA_REPORT"
              sourceRef={inspectedFromReport.reportId}
              contextTitle={`Laporan MAGMA: ${inspectedFromReport.reportTitle}`}
              onClose={() => setInspectedFromReport(null)}
            />
          </div>
        )}

        <Panel>
          <Tabs
            label="Kategori data resmi MAGMA"
            variant="pill"
            value={tab}
            onValueChange={setTab}
            items={[
              {
                value: "ground_movement",
                label: ENDPOINT_META.ground_movement.label,
                icon: <Activity size={16} />,
                content: (
                  <div className="pt-4">
                    <p className="mb-4 text-sm text-fg-muted">{ENDPOINT_META.ground_movement.description}</p>
                    <SnapshotBody
                      snapshot={findSnapshot("ground_movement")}
                      now={now}
                      criticalByEdgeId={criticalByEdgeId}
                      onInspectEdge={handleInspectEdge}
                    />
                  </div>
                ),
              },
              {
                value: "volcano_status",
                label: ENDPOINT_META.volcano_status.label,
                icon: <Mountain size={16} />,
                content: (
                  <div className="pt-4">
                    <p className="mb-4 text-sm text-fg-muted">{ENDPOINT_META.volcano_status.description}</p>
                    <SnapshotBody
                      snapshot={findSnapshot("volcano_status")}
                      now={now}
                      criticalByEdgeId={criticalByEdgeId}
                      onInspectEdge={handleInspectEdge}
                    />
                  </div>
                ),
              },
              {
                value: "earthquake",
                label: ENDPOINT_META.earthquake.label,
                icon: <Waves size={16} />,
                content: (
                  <div className="pt-4">
                    <p className="mb-4 text-sm text-fg-muted">{ENDPOINT_META.earthquake.description}</p>
                    <SnapshotBody
                      snapshot={findSnapshot("earthquake")}
                      now={now}
                      criticalByEdgeId={criticalByEdgeId}
                      onInspectEdge={handleInspectEdge}
                    />
                  </div>
                ),
              },
              {
                value: "zones",
                label: "Zona geometri",
                icon: <Layers size={16} />,
                count: hazards.length,
                content: (
                  <div className="pt-4">
                    <p className="mb-4 text-sm text-fg-muted">
                      Poligon atau area pemeriksaan yang diturunkan dari snapshot aktif untuk lapisan peta dan mode perkiraan.
                    </p>
                    {!hazards.length ? (
                      <EmptyState
                        size="sm"
                        title="Belum ada zona geometri aktif"
                        description="Zona resmi akan tampil setelah snapshot MAGMA yang memuat geometri bahaya tersimpan di database."
                      />
                    ) : (
                      <div className="divide-y divide-[var(--border-soft)]">
                        {hazards.map((h) => {
                          const state = freshness(h, now);
                          return (
                            <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                              <div>
                                <p className="text-sm font-medium text-fg">{h.label ?? `Zona #${h.id}`}</p>
                                <p className="mt-0.5 text-xs text-fg-muted">
                                  Jenis: {h.zone_kind === "CHECK_AREA" ? "Area pemeriksaan (bukan batas resmi)" : "Area resmi"} · Diambil:{" "}
                                  {dateTime(h.fetched_at)}
                                </p>
                              </div>
                              <Badge tone={state.expired ? "danger" : state.stale ? "warning" : "success"} size="sm">
                                {state.expired ? "Kedaluwarsa" : state.stale ? "Tidak terkini" : "Aktif"}
                              </Badge>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Panel>

        <div className="mt-5">
          <Attribution />
        </div>
      </DataGate>
    </>
  );
}
