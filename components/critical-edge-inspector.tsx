"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  ClipboardCheck,
  Crosshair,
  Hospital,
  MapPin,
  Mountain,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge, type BadgeTone } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { SkeletonLayout } from "./uistacks/skeleton";
import { Textarea } from "./uistacks/textarea";
import { Panel, Select } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { message, request } from "@/lib/client";
import {
  DISCLAIMER,
  FACILITY_LABEL,
  SOURCE,
  dateTime,
  number,
  type FacilityType,
  type InspectionRequest,
  type Point,
  type RoadEdge,
} from "@/lib/domain";
import { analyze, closestPointOnEdge } from "@/lib/graph";
import type { MagmaLocationAwarenessResponse } from "@/lib/magma";

function unsurTone(unsur: string | null | undefined): BadgeTone {
  const s = (unsur ?? "").toLocaleLowerCase("id-ID");
  if (s.includes("tinggi")) return "danger";
  if (s.includes("menengah") || s.includes("sedang")) return "warning";
  if (s.includes("rendah")) return "success";
  return "neutral";
}

function edgeMidpoint(edge: RoadEdge): Point {
  const coords = edge.geometry.coordinates;
  if (!coords.length) return { latitude: -6.9147, longitude: 107.6098 };
  const mid = coords[Math.floor(coords.length / 2)];
  return { latitude: mid[1], longitude: mid[0] };
}

export function CriticalEdgeInspector({
  initialEdgeId,
  candidateEdgeIds,
  sourceKind = "CRITICAL_EDGE",
  sourceRef = null,
  contextTitle,
  onClose,
}: {
  initialEdgeId: number;
  candidateEdgeIds?: number[];
  sourceKind?: "CRITICAL_EDGE" | "MAGMA_REPORT" | "MANUAL";
  sourceRef?: string | null;
  contextTitle?: string;
  onClose?: () => void;
}) {
  const { data, profile, offline } = useApp();
  const isCoordinator = profile?.role === "admin" && !profile.must_change_password;

  const [edgeId, setEdgeId] = useState(initialEdgeId);
  const edge = useMemo(() => data?.edges.find((e) => e.id === edgeId) ?? null, [data, edgeId]);
  const roadSegmentIds = useMemo(() => {
    if (!data || !edge?.name?.trim()) return edge ? [edge.id] : [];
    const roadName = edge.name.trim().toLocaleLowerCase("id-ID");
    return data.edges
      .filter(
        (candidate) =>
          candidate.region_id === edge.region_id &&
          candidate.highway_type === edge.highway_type &&
          candidate.name?.trim().toLocaleLowerCase("id-ID") === roadName
      )
      .map((candidate) => candidate.id);
  }, [data, edge]);

  const [pickedPoint, setPickedPoint] = useState<Point | null>(null);
  const [snapDistM, setSnapDistM] = useState<number>(0);

  const [magmaLoading, setMagmaLoading] = useState(false);
  const [magmaError, setMagmaError] = useState("");
  const [magmaRes, setMagmaRes] = useState<MagmaLocationAwarenessResponse | null>(null);

  const [requestReason, setRequestReason] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [createdTask, setCreatedTask] = useState<InspectionRequest | null>(null);

  // Sync edge selection when parent chooses a different row
  useEffect(() => {
    setEdgeId(initialEdgeId);
  }, [initialEdgeId]);

  // Reset point to exact midpoint of selected road edge whenever edge changes
  useEffect(() => {
    if (!edge) return;
    setPickedPoint(edgeMidpoint(edge));
    setSnapDistM(0);
    setCreatedTask(null);
    setRequestError("");
  }, [edge]);

  // Query MAGMA Geohazard Location Awareness for the exact tapped point on the road
  const fetchGeohazard = useCallback(async (pt: Point) => {
    setMagmaLoading(true);
    setMagmaError("");
    try {
      const params = new URLSearchParams({
        lat: pt.latitude.toFixed(5),
        lng: pt.longitude.toFixed(5),
      });
      const res = await request<MagmaLocationAwarenessResponse>(
        `/api/magma/location?${params.toString()}`
      );
      setMagmaRes(res);
    } catch (err) {
      setMagmaError(message(err));
      setMagmaRes(null);
    } finally {
      setMagmaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!pickedPoint) return;
    void fetchGeohazard(pickedPoint);
  }, [pickedPoint, fetchGeohazard]);

  // Compute network cut consequences if THIS single road edge breaks
  const impact = useMemo(() => {
    if (!data || !edge) return null;
    const baseline = analyze(data, "confirmed", new Set());
    if (!baseline.available) return null;
    const cut = analyze(data, "confirmed", new Set([edge.id]));
    const baseById = new Map(baseline.villages.map((v) => [v.id, v]));

    const isolatedVillages = cut.villages
      .filter((v) => baseById.get(v.id)?.status !== "ISOLATED" && v.status === "ISOLATED")
      .sort((a, b) => (b.population_est ?? 0) - (a.population_est ?? 0));

    const detourVillages = cut.villages
      .filter((v) => baseById.get(v.id)?.status === "NORMAL" && v.status === "DETOUR")
      .sort((a, b) => (b.detour_m ?? 0) - (a.detour_m ?? 0));

    const isolatedPopulation = isolatedVillages.reduce((s, v) => s + (v.population_est ?? 0), 0);
    const detourPopulation = detourVillages.reduce((s, v) => s + (v.population_est ?? 0), 0);
    const incompletePop = isolatedVillages.some((v) => v.population_est === null);

    const impactedFacilities = data.facilities.filter(
      (f) => f.is_active && cut.impacted_facilities.includes(f.id)
    );
    const facilityCounts: Record<FacilityType, number> = {
      HOSPITAL: impactedFacilities.filter((f) => f.type === "HOSPITAL").length,
      PUSKESMAS: impactedFacilities.filter((f) => f.type === "PUSKESMAS").length,
      POSKO: impactedFacilities.filter((f) => f.type === "POSKO").length,
    };

    return {
      isolatedVillages,
      detourVillages,
      isolatedPopulation,
      detourPopulation,
      incompletePop,
      impactedFacilities,
      facilityCounts,
    };
  }, [data, edge]);

  // Auto-populate a helpful default reason for the field inspection request
  useEffect(() => {
    if (!edge) return;
    const roadLabel = edge.name ?? `Ruas #${edge.id}`;
    const gmUnsur = magmaRes?.data.ground_movement?.unsur;
    const isoCount = impact?.isolatedVillages.length ?? 0;
    const isoPop = impact?.isolatedPopulation ?? 0;
    const parts = [
      `Periksa kelayakan akses roda empat di ${roadLabel}`,
      contextTitle ? `(${contextTitle})` : "",
      gmUnsur ? `— zona kerentanan gerakan tanah MAGMA: ${gmUnsur}` : "",
      isoCount > 0
        ? `— jalur tunggal bagi ${number(isoCount)} desa (~${number(isoPop)} jiwa)`
        : "",
    ].filter(Boolean);
    setRequestReason(parts.join(" ").slice(0, 480));
  }, [edge, magmaRes, impact, contextTitle]);

  function handleMapTap(raw: Point) {
    if (!edge) {
      setPickedPoint(raw);
      setSnapDistM(0);
      return;
    }
    const snapped = closestPointOnEdge(raw, edge);
    // Snap directly onto the selected critical road geometry if tapped within 800m so point checks stay on the road!
    if (snapped.distance <= 800) {
      setPickedPoint({ latitude: snapped.latitude, longitude: snapped.longitude });
      setSnapDistM(Math.round(snapped.distance));
    } else {
      setPickedPoint(raw);
      setSnapDistM(Math.round(snapped.distance));
    }
    setCreatedTask(null);
  }

  async function submitInspectionRequest() {
    if (!edge || !pickedPoint) return;
    setRequestBusy(true);
    setRequestError("");
    try {
      const res = await request<{ item: InspectionRequest }>("/api/inspections", {
        method: "POST",
        body: JSON.stringify({
          region_id: edge.region_id,
          edge_id: edge.id,
          edge_name: edge.name ?? `Ruas #${edge.id}`,
          latitude: pickedPoint.latitude,
          longitude: pickedPoint.longitude,
          source_kind: sourceKind,
          source_ref: sourceRef,
          magma_unsur: magmaRes?.data.ground_movement?.unsur ?? null,
          affected_villages: impact?.isolatedVillages.length ?? 0,
          affected_population: impact?.isolatedPopulation ?? 0,
          reason: requestReason.trim() || `Pemeriksaan lapangan ${edge.name ?? `Ruas #${edge.id}`}`,
        }),
      });
      setCreatedTask(res.item);
    } catch (err) {
      setRequestError(message(err));
    } finally {
      setRequestBusy(false);
    }
  }

  if (!edge || !data) return null;

  const regionName = data.regions.find((r) => r.id === edge.region_id)?.name ?? `Wilayah #${edge.region_id}`;
  const candidateEdges = (candidateEdgeIds ?? [edge.id])
    .map((id) => data.edges.find((e) => e.id === id))
    .filter((e): e is RoadEdge => Boolean(e));

  const gm = magmaRes?.data.ground_movement;
  const vol = magmaRes?.data.volcano;
  const volAdv = magmaRes?.data.volcano_advisory;
  const eq = magmaRes?.data.earthquake;
  const ts = magmaRes?.data.tsunami;
  const hasAnyHazard = Boolean(gm || vol || volAdv || eq || ts);

  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-soft)] pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning" size="md">
              Periksa Ruas Kritis
            </Badge>
            {contextTitle && (
              <Badge tone="neutral" size="md">
                {contextTitle}
              </Badge>
            )}
          </div>
          <h2 className="mt-1.5 break-words text-lg font-semibold text-fg sm:text-xl">
            {edge.name ?? `Ruas #${edge.id}`}{" "}
            <span className="text-sm font-normal text-fg-muted">
              ({edge.highway_type} · {number(edge.length_m)} m · {regionName})
            </span>
          </h2>
          <p className="mt-1 text-xs leading-5 text-fg-muted">
            Pilih titik pada peta untuk melihat kerawanan dan dampak jika ruas terputus.
          </p>
        </div>
        {onClose && (
          <Button variant="ghost" size="sm" aria-label="Tutup panel pemeriksaan ruas" onClick={onClose}>
            <X size={16} /> Tutup
          </Button>
        )}
      </div>

      {candidateEdges.length > 1 && (
        <div className="max-w-md">
          <Select
            label="Pilih ruas"
            value={String(edge.id)}
            onChange={(e) => setEdgeId(Number(e.target.value))}
          >
            {candidateEdges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name ?? `Ruas #${c.id}`} ({c.highway_type} · {number(c.length_m)} m)
              </option>
            ))}
          </Select>
        </div>
      )}

      <div className="space-y-5">
        {/* Left: Interactive Map to tap exact bridge/point on the critical road */}
        <div className="space-y-2.5">
          <div className="h-[300px] overflow-hidden rounded-[16px] sm:h-[380px]">
            <MapView
              compact
              point={pickedPoint}
                routeEdges={roadSegmentIds}
              onPick={handleMapTap}
            />
          </div>
          <div className="flex flex-col items-stretch gap-2 rounded-[12px] bg-subtle px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-fg">
              <Crosshair size={14} className="text-[var(--select)]" />
              Titik yang diperiksa:{" "}
              <strong className="font-mono tabular-nums">
                {pickedPoint
                  ? `${pickedPoint.latitude.toFixed(5)}, ${pickedPoint.longitude.toFixed(5)}`
                  : "—"}
              </strong>
              {snapDistM > 0 && (
                <span className="text-fg-muted">(disesuaikan ke garis ruas, selisih klik {snapDistM} m)</span>
              )}
            </span>
            {pickedPoint && (
              <Button
                variant="ghost"
                size="xs"
                leadingIcon={<RefreshCw size={12} />}
                className="self-start sm:self-auto"
                loading={magmaLoading}
                onClick={() => void fetchGeohazard(pickedPoint)}
              >
                Tanya ulang titik ini
              </Button>
            )}
          </div>
          <details className="text-[11px] leading-4 text-fg-muted">
            <summary className="w-fit cursor-pointer">Batas ketelitian titik</summary>
            <p className="mt-1">Hasil pada titik ini tidak mewakili seluruh panjang jalan.</p>
          </details>
        </div>

        {/* Right: Dual decision panel — (1) Official MAGMA Geohazard at point + (2) LokaAkses network impact if road breaks */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Card 1: MAGMA Geohazard Location Awareness */}
          <div className="space-y-3 rounded-[16px] bg-subtle p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                  <Mountain size={15} /> Kerawanan di titik ini
                </p>
                <p className="mt-0.5 text-[11px] text-fg-muted">Sumber: {SOURCE}</p>
              </div>
              {magmaRes && (
                <Badge tone={magmaRes.stale ? "warning" : "neutral"} size="sm">
                  {magmaRes.stale ? "Cache tidak terkini" : magmaRes.cached ? "Cache 30m" : "Langsung"}
                </Badge>
              )}
            </div>

            {magmaLoading ? (
              <SkeletonLayout layout="list" rows={2} label="Memeriksa kerawanan titik ke MAGMA" />
            ) : magmaError ? (
              <AlertBanner
                variant="warning"
                title="Data titik MAGMA belum dapat dimuat"
                action={
                  pickedPoint
                    ? { label: "Coba lagi", onClick: () => void fetchGeohazard(pickedPoint) }
                    : undefined
                }
              >
                {magmaError}
              </AlertBanner>
            ) : magmaRes ? (
              <div className="space-y-2.5 text-xs leading-5">
                {(magmaRes.data.kab_kota || magmaRes.data.provinsi) && (
                  <p className="text-fg-muted">
                    Wilayah peta PVMBG:{" "}
                    <strong className="text-fg">
                      {[magmaRes.data.kab_kota, magmaRes.data.provinsi].filter(Boolean).join(", ")}
                    </strong>
                  </p>
                )}

                {gm ? (
                  <div className="space-y-1.5 rounded-[12px] bg-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-fg">Kerentanan Gerakan Tanah</span>
                      <Badge tone={unsurTone(gm.unsur)} size="md">
                        {gm.unsur}
                      </Badge>
                    </div>
                    {gm.keterangan && <p className="text-fg-muted">{gm.keterangan}</p>}
                    {(gm.zona || gm.wilayah) && (
                      <p className="text-[11px] text-fg-muted">
                        {[gm.wilayah, gm.zona ? `Zona ${gm.zona}` : null].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-[12px] bg-surface p-3 text-fg-muted">
                    Titik ini berada di luar poligon zona kerentanan gerakan tanah yang terpetakan pada respons MAGMA.
                  </div>
                )}

                {vol && (
                  <div className="space-y-1 rounded-[12px] bg-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-fg">KRB Gunung Api · {vol.namobj}</span>
                      <Badge tone={vol.indga >= 2 ? "danger" : "warning"} size="sm">
                        KRB {vol.indga}
                      </Badge>
                    </div>
                    {vol.remark && <p className="text-fg-muted">{vol.remark}</p>}
                  </div>
                )}

                {volAdv && (
                  <div className="space-y-1 rounded-[12px] bg-surface p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-fg">
                        Overlay Pemodelan Gunung Api (Bukan KRB) · {volAdv.namobj}
                      </span>
                      <Badge tone="warning" size="sm">
                        Provisional
                      </Badge>
                    </div>
                    {volAdv.remark && <p className="text-fg-muted">{volAdv.remark}</p>}
                  </div>
                )}

                {eq && (
                  <div className="space-y-1 rounded-[12px] bg-surface p-3">
                    <p className="font-semibold text-fg">{eq.kelas}</p>
                    {eq.namobj && <p className="text-fg-muted">{eq.namobj}</p>}
                  </div>
                )}

                {ts && (
                  <div className="space-y-1 rounded-[12px] bg-surface p-3">
                    <p className="font-semibold text-fg">KRB Tsunami: {ts.unsur}</p>
                    {ts.wilayah && <p className="text-fg-muted">{ts.wilayah}</p>}
                  </div>
                )}

                {!hasAnyHazard && (
                  <p className="text-fg-muted">
                    Tidak ada zona bahaya geologi yang beririsan langsung pada koordinat titik ini.
                  </p>
                )}

                <p className="text-[11px] text-fg-muted">
                  Pembaruan sumber: {magmaRes.source_updated_at ? dateTime(magmaRes.source_updated_at) : "tidak tersedia dari endpoint MAGMA"} · Diambil aplikasi: {dateTime(magmaRes.fetched_at)} · {DISCLAIMER}
                </p>
              </div>
            ) : null}
          </div>

          {/* Card 2: LokaAkses Road Network Impact Analysis */}
          <div className="space-y-3 rounded-[16px] bg-subtle p-4">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <AlertTriangle size={15} /> Dampak jika ruas terputus
              </p>
            </div>

            {impact ? (
              <div className="space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[12px] bg-surface p-3">
                    <p className="flex items-center gap-1 text-fg-muted">
                      <MapPin size={13} /> Desa terisolasi
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-fg">
                      {number(impact.isolatedVillages.length)}{" "}
                      <span className="text-xs font-normal text-fg-muted">desa</span>
                    </p>
                  </div>
                  <div className="rounded-[12px] bg-surface p-3">
                    <p className="flex items-center gap-1 text-fg-muted">
                      <Users size={13} /> Warga kehilangan akses
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-fg">
                      {number(impact.isolatedPopulation)}{" "}
                      <span className="text-xs font-normal text-fg-muted">
                        jiwa{impact.incompletePop ? "+" : ""}
                      </span>
                    </p>
                  </div>
                </div>

                {impact.isolatedVillages.length > 0 && (
                  <details className="rounded-[12px] bg-surface p-3">
                    <summary className="cursor-pointer font-medium text-fg">Lihat desa terdampak ({impact.isolatedVillages.length})</summary>
                    <ul className="mt-1.5 space-y-1 text-fg-muted">
                      {impact.isolatedVillages.slice(0, 6).map((v) => (
                        <li key={v.id} className="flex items-center justify-between gap-2">
                          <Link href={`/desa/${v.id}`} className="font-medium text-fg hover:underline">
                            {v.name}
                          </Link>
                          <span className="tabular-nums">
                            {v.population_est === null ? "—" : `${number(v.population_est)} jiwa`}
                          </span>
                        </li>
                      ))}
                      {impact.isolatedVillages.length > 6 && (
                        <li>+{impact.isolatedVillages.length - 6} desa lainnya</li>
                      )}
                    </ul>
                  </details>
                )}

                {impact.detourVillages.length > 0 && (
                  <p className="rounded-[12px] bg-surface p-2.5 text-fg-muted">
                    Selain itu, <strong className="text-fg">{number(impact.detourVillages.length)} desa</strong>{" "}
                    (~{number(impact.detourPopulation)} jiwa) harus memutar lebih jauh menuju fasilitas vital.
                  </p>
                )}

                {impact.impactedFacilities.length > 0 && (
                  <details className="rounded-[12px] bg-surface p-3">
                    <summary className="cursor-pointer font-medium text-fg">Lihat fasilitas terkait</summary>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {(["HOSPITAL", "PUSKESMAS", "POSKO"] as FacilityType[])
                        .filter((t) => impact.facilityCounts[t] > 0)
                        .map((t) => (
                          <Badge key={t} tone="neutral" size="sm">
                            {impact.facilityCounts[t]} {FACILITY_LABEL[t]}
                          </Badge>
                        ))}
                    </div>
                  </details>
                )}
              </div>
            ) : (
              <p className="text-xs text-fg-muted">
                Perhitungan dampak jaringan belum tersedia.
              </p>
            )}
          </div>

          {/* Card 3: Action — Request Field Inspection (Coordinator) or Record Direct Inspection (Responder) */}
          {isCoordinator ? (
            <div className="space-y-3 rounded-[16px] bg-subtle p-4 lg:col-span-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <ClipboardCheck size={15} /> Pemeriksaan lapangan
              </p>

              {createdTask ? (
                <AlertBanner
                  variant="success"
                  title="Permintaan pemeriksaan berhasil dibuat"
                  action={{ label: "Buka daftar pemeriksaan", href: "/relawan/pemeriksaan" }}
                >
                  Relawan dapat membuka lokasi titik{" "}
                  <strong className="font-mono tabular-nums">
                    {createdTask.latitude.toFixed(5)}, {createdTask.longitude.toFixed(5)}
                  </strong>{" "}
                  dan mencatat kondisi roda empat (termasuk saat offline).
                </AlertBanner>
              ) : (
                <>
                  <details>
                    <summary className="w-fit cursor-pointer text-xs font-medium text-fg">Ubah instruksi untuk relawan</summary>
                    <div className="mt-2">
                      <Textarea
                        label="Instruksi untuk relawan lapangan"
                        value={requestReason}
                        onValueChange={setRequestReason}
                        minRows={2}
                        maxLength={500}
                      />
                    </div>
                  </details>
                  {requestError && (
                    <AlertBanner variant="danger" title="Gagal meminta pemeriksaan">
                      {requestError}
                    </AlertBanner>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="lg"
                      className="flex-1"
                      leadingIcon={<ClipboardCheck size={16} />}
                      loading={requestBusy}
                      disabled={offline || !pickedPoint}
                      onClick={() => void submitInspectionRequest()}
                    >
                      Minta pemeriksaan
                    </Button>
                    {pickedPoint && (
                      <Link
                        href={`/relawan/lapor?edge=${edge.id}&region=${edge.region_id}&lat=${pickedPoint.latitude.toFixed(6)}&lng=${pickedPoint.longitude.toFixed(6)}`}
                        className="link-button"
                      >
                        Catat langsung <ArrowUpRight size={14} />
                      </Link>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : profile && !profile.must_change_password && pickedPoint ? (
            <div className="rounded-[16px] bg-subtle p-4 lg:col-span-2">
              <Link
                href={`/relawan/lapor?edge=${edge.id}&region=${edge.region_id}&lat=${pickedPoint.latitude.toFixed(6)}&lng=${pickedPoint.longitude.toFixed(6)}`}
                className="link-button primary w-full justify-center"
              >
                <ClipboardCheck size={16} /> Catat pemeriksaan di titik ini
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}
