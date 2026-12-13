"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Camera, CloudOff, RefreshCw, Send, Trash2 } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { Pagination } from "./uistacks/pagination";
import { SkeletonLayout } from "./uistacks/skeleton";
import { Tabs } from "./uistacks/tabs";
import { PageTitle, Panel, StatusBadge } from "./common";
import { useApp } from "./providers";
import { useResource } from "./use-resource";
import { REPORT_TYPE_LABEL, dateTime, type ReportStatus, type RoadReport } from "@/lib/domain";
import { queuedReports, removeQueued, syncQueue, type QueuedReport } from "@/lib/offline";
import { message } from "@/lib/client";
import AnimatedList from "./ui/animated-list";
import { Modal } from "./modal";

type ReportsResponse = {
  rows: RoadReport[];
  total: number | null;
  page: number;
};

const TYPE_LABEL = REPORT_TYPE_LABEL;

export function MyReportsView() {
  const { data, profile, offline } = useApp();
  const [status, setStatus] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState<QueuedReport[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [queueError, setQueueError] = useState("");
  const [openPhotos, setOpenPhotos] = useState<Record<string, boolean>>({});
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const queryUrl = `/api/reports?page=${page - 1}${status !== "ALL" ? `&status=${status}` : ""}`;
  const res = useResource<ReportsResponse>(queryUrl);

  const loadQueue = useCallback(async () => {
    if (!profile) return;
    try {
      setQueue(await queuedReports(profile.id));
    } catch {
      setQueue([]);
    }
  }, [profile]);

  useEffect(() => {
    void loadQueue();
    const handler = () => void loadQueue();
    window.addEventListener("queue-changed", handler);
    return () => window.removeEventListener("queue-changed", handler);
  }, [loadQueue]);

  async function retrySync() {
    if (!profile) return;
    setSyncing(true);
    setQueueError("");
    try {
      await syncQueue(profile.id);
      await loadQueue();
      await res.reload();
    } catch (e) {
      setQueueError(message(e));
    } finally {
      setSyncing(false);
    }
  }

  async function discardQueued(clientUuid: string) {
    try {
      await removeQueued(clientUuid);
      await loadQueue();
    } catch (e) {
      setQueueError(message(e));
    }
  }

  const regionName = (id: number) => data?.regions.find((r) => r.id === id)?.name ?? `Wilayah #${id}`;
  const rows = res.data?.rows ?? [];
  const total = res.data?.total ?? rows.length;
  const selectedReport = selectedReportId ? rows.find((report) => report.id === selectedReportId) ?? null : null;

  return (
    <>
      <PageTitle
        title="Laporan saya"
        description="Pantau status verifikasi laporan gangguan jalan yang Anda kirim serta kelola antrean laporan offline di perangkat ini."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="lg"
              leadingIcon={<RefreshCw size={16} />}
              loading={res.loading}
              onClick={() => void res.reload()}
            >
              Muat ulang
            </Button>
            <Link href="/relawan/lapor" className="link-button primary">
              Buat laporan <ArrowUpRight size={16} />
            </Link>
          </div>
        }
      />

      {queue.length > 0 && (
        <Panel className="mb-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CloudOff size={18} strokeWidth={1.5} />
              <h2 className="text-base font-semibold">Antrean offline di perangkat</h2>
              <Badge tone="warning" size="sm">
                {queue.length} menunggu kirim
              </Badge>
            </div>
            <Button
              variant="primary"
              size="md"
              leadingIcon={<Send size={15} />}
              disabled={offline}
              loading={syncing}
              onClick={() => void retrySync()}
            >
              Kirim antrean sekarang
            </Button>
          </div>

          {queueError && (
            <AlertBanner variant="danger" title="Sinkronisasi antrean belum berhasil">
              {queueError}
            </AlertBanner>
          )}

          <div className="divide-y divide-[var(--border-soft)]">
            {queue.map((item) => (
              <div key={item.client_uuid} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium text-fg">
                    {TYPE_LABEL[item.fields.report_type as RoadReport["report_type"]] ?? item.fields.report_type} ·{" "}
                    {regionName(Number(item.fields.region_id))}
                  </p>
                  <p className="text-sm text-fg-muted">{item.fields.description}</p>
                  <p className="text-xs text-fg-muted tabular-nums">
                    Dicatat: {dateTime(item.created_at)} · Koordinat: {Number(item.fields.latitude).toFixed(5)},{" "}
                    {Number(item.fields.longitude).toFixed(5)}
                    {item.photo ? " · Dengan foto" : ""}
                  </p>
                  {item.error && <p className="text-xs text-danger-text">Kendala terakhir: {item.error}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  leadingIcon={<Trash2 size={15} />}
                  onClick={() => void discardQueued(item.client_uuid)}
                >
                  Hapus
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel className="space-y-4">
        <Tabs
          label="Filter status laporan"
          variant="pill"
          value={status}
          onValueChange={(next) => {
            setStatus(next);
            setPage(1);
          }}
          items={[
            { value: "ALL", label: "Semua" },
            { value: "PENDING", label: "Menunggu verifikasi" },
            { value: "VERIFIED", label: "Terverifikasi" },
            { value: "REJECTED", label: "Ditolak" },
            { value: "RESOLVED", label: "Sudah dibuka kembali" },
          ]}
        />

        {res.loading && !res.data ? (
          <SkeletonLayout layout="list" rows={4} label="Memuat daftar laporan Anda" />
        ) : res.error ? (
          <EmptyState
            variant="error"
            title="Riwayat laporan gagal dimuat"
            description={res.error}
            primaryAction={{ label: "Coba kembali", onClick: () => void res.reload(), loading: res.loading }}
          />
        ) : !rows.length ? (
          <EmptyState
            size="sm"
            title="Belum ada laporan pada status ini"
            description="Laporan gangguan akses yang Anda kirim akan muncul di sini beserta catatan verifikasi dari koordinator."
            primaryAction={{ label: "Buat laporan baru", href: "/relawan/lapor" }}
          />
        ) : (
          <>
          <AnimatedList
            items={rows.map((report) => ({
              id: report.id,
              title: TYPE_LABEL[report.report_type],
              description: `${regionName(report.region_id)} · ${dateTime(report.created_at)}`,
              meta: report.status,
              badge: <StatusBadge status={report.status as ReportStatus} />,
              data: report,
            }))}
            selectedIndex={rows.findIndex((report) => report.id === selectedReport?.id)}
            onItemSelect={(item) => item.data && setSelectedReportId(item.data.id)}
            animation="pop" maxHeight={480} radius={14} gap={8} stagger={0.04}
            showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
          />
          {selectedReport && (() => {
              const report = selectedReport;
              const showPhoto = !!openPhotos[report.id];
              const edge = report.edge_id ? data?.edges.find((e) => e.id === report.edge_id) : null;
              return (
                <Modal open={!!selectedReport} title={TYPE_LABEL[report.report_type]} onClose={() => setSelectedReportId(null)} size="md">
                <article className="space-y-3 rounded-[16px] bg-subtle p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-fg">{TYPE_LABEL[report.report_type]}</h3>
                        <StatusBadge status={report.status as ReportStatus} />
                      </div>
                      <p className="mt-1 text-xs text-fg-muted">
                        {regionName(report.region_id)} · Dicatat lapangan {dateTime(report.captured_at)} · Diterima{" "}
                        {dateTime(report.created_at)}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-fg-muted tabular-nums">
                      {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                    </span>
                  </div>

                  <p className="text-sm leading-6 text-fg">{report.description}</p>

                  {edge && (
                    <p className="text-xs text-fg-muted">
                      Ruas terhubung: <strong className="text-fg">{edge.name ?? `Ruas #${edge.id}`}</strong>
                    </p>
                  )}

                  {report.review_note && (
                    <AlertBanner
                      variant={report.status === "REJECTED" ? "danger" : "info"}
                      title="Catatan koordinator"
                    >
                      {report.review_note}
                    </AlertBanner>
                  )}

                  {report.photo_path && (
                    <div className="space-y-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<Camera size={15} />}
                        onClick={() => setOpenPhotos((prev) => ({ ...prev, [report.id]: !prev[report.id] }))}
                      >
                        {showPhoto ? "Sembunyikan foto" : "Lihat foto laporan"}
                      </Button>
                      {showPhoto && (
                        <div className="overflow-hidden rounded-[14px] bg-subtle p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`/api/reports/${report.id}/photo`}
                            alt={`Foto laporan ${TYPE_LABEL[report.report_type]}`}
                            className="max-h-72 rounded-[10px] object-contain"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </article>
                </Modal>
              );
            })()}
          </>
        )}

        {total > 50 && (
          <div className="pt-2">
            <Pagination
              total={total}
              page={page}
              pageSize={50}
              pageSizes={[]}
              locale="id-ID"
              itemLabel="laporan"
              onPageChange={setPage}
            />
          </div>
        )}
      </Panel>
    </>
  );
}
