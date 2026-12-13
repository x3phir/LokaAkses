"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  MapPin,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge, type BadgeTone } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { FilterChips } from "./uistacks/filter-chips";
import { SkeletonLayout } from "./uistacks/skeleton";
import { Attribution, DataGate, PageTitle, Panel, Select } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { message, request } from "@/lib/client";
import {
  INSPECTION_OUTCOME_LABEL,
  INSPECTION_STATUS_LABEL,
  dateTime,
  number,
  type InspectionOutcome,
  type InspectionRequest,
  type InspectionStatus,
} from "@/lib/domain";
import { cacheInspections, cachedInspections, queuedReports, type QueuedReport } from "@/lib/offline";

type InspectionsPayload = {
  rows: InspectionRequest[];
  counts: Record<InspectionStatus, number>;
};

const SOURCE_KIND_LABEL: Record<InspectionRequest["source_kind"], string> = {
  CRITICAL_EDGE: "Periksa Ruas Kritis",
  MAGMA_REPORT: "Laporan MAGMA",
  MANUAL: "Permintaan Posko",
};

function outcomeTone(outcome: InspectionOutcome | null): BadgeTone {
  if (outcome === "PASSABLE") return "success";
  if (outcome === "BLOCKED") return "danger";
  return "warning";
}

function statusTone(status: InspectionStatus): BadgeTone {
  if (status === "OPEN") return "warning";
  if (status === "COMPLETED") return "success";
  return "neutral";
}

export function InspectionsView() {
  const { data, profile, offline } = useApp();
  const [rows, setRows] = useState<InspectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fromCacheAt, setFromCacheAt] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string[]>(["OPEN"]);
  const [regionFilter, setRegionFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueuedReport[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "info" | "success" | "danger"; text: string } | null>(null);

  const isCoordinator = profile?.role === "admin" && !profile.must_change_password;

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await request<InspectionsPayload>("/api/inspections");
      setRows(res.rows);
      setFromCacheAt(null);
      await cacheInspections(res.rows).catch(() => {});
    } catch (err) {
      const cached = await cachedInspections().catch(() => undefined);
      if (cached) {
        setRows(cached.rows);
        setFromCacheAt(cached.cached_at);
      } else {
        setError(message(err));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOfflineQueue = useCallback(async () => {
    if (!profile) return;
    const q = await queuedReports(profile.id).catch(() => []);
    setQueue(q);
  }, [profile]);

  useEffect(() => {
    void loadTasks();
    void loadOfflineQueue();
    const onQueueChange = () => void loadOfflineQueue();
    const onOnline = () => void loadTasks();
    window.addEventListener("queue-changed", onQueueChange);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("queue-changed", onQueueChange);
      window.removeEventListener("online", onOnline);
    };
  }, [loadTasks, loadOfflineQueue]);

  const counts = useMemo(() => {
    return {
      OPEN: rows.filter((r) => r.status === "OPEN").length,
      COMPLETED: rows.filter((r) => r.status === "COMPLETED").length,
      CANCELLED: rows.filter((r) => r.status === "CANCELLED").length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const activeStatus = statusFilter[0] ?? "";
    return rows.filter((r) => {
      if (activeStatus && r.status !== activeStatus) return false;
      if (regionFilter && String(r.region_id) !== regionFilter) return false;
      return true;
    });
  }, [rows, statusFilter, regionFilter]);

  const selected = filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? null;

  const queuedByTaskId = useMemo(() => {
    const m = new Map<string, QueuedReport>();
    for (const q of queue) {
      if (q.fields.inspection_id) m.set(q.fields.inspection_id, q);
    }
    return m;
  }, [queue]);

  async function updateTask(id: string, action: "CANCELLED" | "REOPEN") {
    setBusyId(id);
    setFeedback(null);
    try {
      await request(`/api/inspections/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      setFeedback({
        tone: "success",
        text:
          action === "CANCELLED"
            ? "Tugas pemeriksaan dibatalkan."
            : "Tugas pemeriksaan dibuka kembali untuk relawan.",
      });
      await loadTasks();
    } catch (err) {
      setFeedback({ tone: "danger", text: message(err) });
    } finally {
      setBusyId(null);
    }
  }

  const regionName = (id: number) => data?.regions.find((r) => r.id === id)?.name ?? `Wilayah #${id}`;

  return (
    <>
      <PageTitle
        title="Pemeriksaan lapangan"
        description="Pilih tugas, lihat lokasinya, lalu catat hasil pemeriksaan."
      />

      {fromCacheAt && (
        <div className="mb-4">
          <AlertBanner variant="warning" title="Menampilkan daftar pemeriksaan tersimpan offline">
            Salinan terakhir: {dateTime(fromCacheAt)}.
          </AlertBanner>
        </div>
      )}

      {queue.length > 0 && (
        <div className="mb-4">
          <AlertBanner
            variant="info"
            icon={<CloudOff size={20} />}
            title={`${queue.length} laporan menunggu pengiriman`}
            action={{ label: "Lihat antrean", href: "/relawan/laporan-saya" }}
          >
            Akan dikirim saat koneksi tersedia.
          </AlertBanner>
        </div>
      )}

      {feedback && (
        <div className="mb-4">
          <AlertBanner
            variant={feedback.tone}
            title="Status pemeriksaan"
            dismissible
            onOpenChange={(open) => !open && setFeedback(null)}
          >
            {feedback.text}
          </AlertBanner>
        </div>
      )}

      <DataGate>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-warning-soft px-3 py-1.5 text-warning-text"><strong className="tabular-nums">{number(counts.OPEN)}</strong> menunggu</span>
          <span className="rounded-full bg-success-soft px-3 py-1.5 text-success-text"><strong className="tabular-nums">{number(counts.COMPLETED)}</strong> selesai</span>
          <Button variant="ghost" size="sm" leadingIcon={<RefreshCw size={15} />} loading={loading} onClick={() => void loadTasks()}>
            Muat ulang
          </Button>
        </div>

        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <FilterChips
            aria-label="Filter status pemeriksaan"
            multiple={false}
            all="Semua"
            allCount={rows.length}
            clearLabel={false}
            locale="id-ID"
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: "OPEN", label: "Menunggu", count: counts.OPEN },
              { value: "COMPLETED", label: "Selesai", count: counts.COMPLETED },
              { value: "CANCELLED", label: "Dibatalkan", count: counts.CANCELLED },
            ]}
          />
          <div className="w-full sm:w-56">
            <Select
              label="Wilayah"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
            >
              <option value="">Semua wilayah</option>
              {data?.regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {loading && !rows.length ? (
          <Panel>
            <SkeletonLayout layout="list" rows={4} label="Memuat daftar pemeriksaan lapangan" />
          </Panel>
        ) : error ? (
          <Panel>
            <EmptyState
              variant="error"
              title="Daftar pemeriksaan gagal dimuat"
              description={error}
              primaryAction={{ label: "Coba kembali", onClick: () => void loadTasks(), loading }}
            />
          </Panel>
        ) : !filtered.length ? (
          <Panel>
            <EmptyState
              meta="Daftar kosong"
              title="Belum ada tugas pemeriksaan pada filter ini"
              description={isCoordinator ? "Pilih ruas kritis untuk membuat tugas baru." : "Belum ada tugas baru. Anda bisa mencatat kondisi akses mandiri."}
              primaryAction={
                isCoordinator
                  ? { label: "Buka Kerentanan Akses", href: "/kerentanan" }
                  : { label: "Catat kondisi akses", href: "/relawan/lapor" }
              }
            />
          </Panel>
        ) : (
          <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
            <Panel className="min-w-0 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Daftar lokasi pemeriksaan</h2>
                <Badge tone="neutral" size="sm">
                  {number(filtered.length)} tugas
                </Badge>
              </div>
              <div className="max-h-[520px] divide-y divide-[var(--border-soft)] overflow-y-auto">
                {filtered.map((item) => {
                  const active = selected?.id === item.id;
                  const queuedLocal = queuedByTaskId.get(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex w-full flex-col gap-1 rounded-[12px] p-3 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] ${
                        active ? "bg-select-soft" : "hover:bg-subtle"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-fg">
                          {item.edge_name ?? `Ruas #${item.edge_id}`}
                        </span>
                        <Badge tone={statusTone(item.status)} size="sm">
                          {INSPECTION_STATUS_LABEL[item.status]}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-fg-muted">{regionName(item.region_id)} · {SOURCE_KIND_LABEL[item.source_kind]}</p>
                      {(item.outcome || queuedLocal) && <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {item.outcome && (
                          <Badge tone={outcomeTone(item.outcome)} size="sm">
                            {INSPECTION_OUTCOME_LABEL[item.outcome]}
                          </Badge>
                        )}
                        {queuedLocal && (
                          <Badge tone="accent" size="sm">
                            Tersimpan offline
                          </Badge>
                        )}
                      </div>}
                    </button>
                  );
                })}
              </div>
            </Panel>

            {selected && (
              <Panel className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold text-fg">
                        {selected.edge_name ?? `Ruas #${selected.edge_id}`}
                      </h2>
                      <Badge tone={statusTone(selected.status)} size="md">
                        {INSPECTION_STATUS_LABEL[selected.status]}
                      </Badge>
                      {selected.outcome && (
                        <Badge tone={outcomeTone(selected.outcome)} size="md">
                          {INSPECTION_OUTCOME_LABEL[selected.outcome]}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-fg-muted">{regionName(selected.region_id)}</p>
                  </div>
                </div>

                <div className="rounded-[14px] bg-subtle p-4 text-sm leading-6 text-fg">
                  <p className="text-xs font-medium text-fg-muted">Yang perlu diperiksa</p>
                  <p className="mt-1 line-clamp-2 font-medium">{selected.reason}</p>
                  <details className="group mt-2 text-xs text-fg-muted">
                    <summary className="w-fit cursor-pointer rounded-md font-medium text-[var(--select-text)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)]">Lihat detail tugas</summary>
                    <p className="mt-2 text-sm leading-6">{selected.reason}</p>
                    <p className="mt-2">Diminta oleh {selected.requested_by_name} · {dateTime(selected.created_at)}</p>
                    <p className="mt-1 inline-flex items-center gap-1 font-mono tabular-nums"><MapPin size={13} /> {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}</p>
                  </details>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    {selected.magma_unsur && (
                      <Badge tone="warning" size="md">
                        MAGMA: {selected.magma_unsur}
                      </Badge>
                    )}
                    {selected.affected_villages > 0 && (
                      <Badge tone="danger" size="md">
                        {number(selected.affected_villages)} desa berpotensi terdampak
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="h-[300px] min-h-0 overflow-hidden rounded-[18px] sm:h-[340px]">
                  <MapView
                    compact
                    point={{ latitude: selected.latitude, longitude: selected.longitude }}
                    routeEdges={[selected.edge_id]}
                  />
                </div>

                {selected.outcome_note && (
                  <details className="rounded-[14px] bg-subtle p-4 text-sm">
                    <summary className="w-fit cursor-pointer font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)]">Lihat hasil pemeriksaan</summary>
                    <p className="mt-3 text-fg-muted">{selected.outcome_note}</p>
                    {selected.completed_at && <p className="mt-2 text-xs text-fg-muted">{selected.completed_by_name ? `${selected.completed_by_name} · ` : ""}{dateTime(selected.completed_at)}</p>}
                    {selected.outcome === "BLOCKED" && <p className="mt-2 text-xs text-warning-text">Menunggu verifikasi posko sebelum tampil di peta publik.</p>}
                  </details>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-soft)] pt-4">
                  {selected.status === "OPEN" && (
                    <Link
                      href={`/relawan/lapor?task=${encodeURIComponent(selected.id)}&edge=${selected.edge_id}&region=${selected.region_id}&lat=${selected.latitude.toFixed(6)}&lng=${selected.longitude.toFixed(6)}`}
                      className="link-button primary"
                    >
                      <ClipboardCheck size={16} /> Catat hasil pemeriksaan
                    </Link>
                  )}

                  {isCoordinator && selected.outcome === "BLOCKED" && (
                    <Link href="/koordinator/verifikasi" className="link-button">
                      <CheckCircle2 size={16} /> Tinjau di antrean verifikasi
                    </Link>
                  )}

                  {isCoordinator && selected.status === "OPEN" && !offline && (
                    <Button
                      variant="secondary"
                      size="lg"
                      leadingIcon={<XCircle size={16} />}
                      loading={busyId === selected.id}
                      onClick={() => void updateTask(selected.id, "CANCELLED")}
                    >
                      Batalkan tugas
                    </Button>
                  )}

                  {isCoordinator && selected.status !== "OPEN" && !offline && (
                    <Button
                      variant="secondary"
                      size="lg"
                      leadingIcon={<RotateCcw size={16} />}
                      loading={busyId === selected.id}
                      onClick={() => void updateTask(selected.id, "REOPEN")}
                    >
                      Minta cek ulang
                    </Button>
                  )}
                </div>
              </Panel>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {isCoordinator ? (
            <Link href="/kerentanan" className="link-button">Periksa ruas kritis <ArrowUpRight size={16} /></Link>
          ) : (
            <Link href="/relawan/lapor" className="link-button">Catat kondisi mandiri <ArrowUpRight size={16} /></Link>
          )}
        </div>
        <details className="mt-5 text-sm text-fg-muted">
          <summary className="w-fit cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)]">Sumber dan batasan data</summary>
          <div className="mt-2"><Attribution /></div>
        </details>
      </DataGate>
    </>
  );
}
