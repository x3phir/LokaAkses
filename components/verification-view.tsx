"use client";

import { useMemo, useState } from "react";
import { Camera, CheckCircle2, RefreshCw, RotateCcw, XCircle } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { Pagination } from "./uistacks/pagination";
import { SkeletonLayout } from "./uistacks/skeleton";
import { Tabs } from "./uistacks/tabs";
import { Textarea } from "./uistacks/textarea";
import AnimatedList from "./ui/animated-list";
import { PageTitle, Panel, Select, StatusBadge } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { useResource } from "./use-resource";
import { REPORT_TYPE_LABEL, dateTime, number, type RoadReport } from "@/lib/domain";
import { nearestEdgesToPoint } from "@/lib/graph";
import { message, request } from "@/lib/client";

type ReportsResponse = {
  rows: RoadReport[];
  total: number | null;
  page: number;
};

const TYPE_LABEL = REPORT_TYPE_LABEL;

export function VerificationView() {
  const { data, refresh } = useApp();
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [edgeId, setEdgeId] = useState("");
  const [note, setNote] = useState("");
  const [showPhoto, setShowPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  const url = `/api/reports?scope=all&page=${page - 1}${status !== "ALL" ? `&status=${status}` : ""}`;
  const res = useResource<ReportsResponse>(url);

  const rows = res.data?.rows ?? [];
  const total = res.data?.total ?? rows.length;
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;

  const nearestEdges = useMemo(() => {
    if (!selected || !data?.edges.length) return [];
    const target = { latitude: selected.latitude, longitude: selected.longitude };
    return nearestEdgesToPoint(target, data.edges, 25);
  }, [selected, data]);

  const effectiveEdgeId = edgeId || (selected?.edge_id ? String(selected.edge_id) : nearestEdges[0] ? String(nearestEdges[0].edge.id) : "");

  function selectReport(report: RoadReport) {
    setSelectedId(report.id);
    setEdgeId(report.edge_id ? String(report.edge_id) : "");
    setNote(report.review_note ?? "");
    setShowPhoto(false);
    setFeedback(null);
  }

  async function submitAction(action: "VERIFIED" | "REJECTED" | "RESOLVED") {
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const chosenEdge =
        action === "VERIFIED"
          ? Number(effectiveEdgeId)
          : action === "RESOLVED"
            ? selected.edge_id
            : null;
      if (action === "VERIFIED" && (!chosenEdge || !Number.isFinite(chosenEdge))) {
        throw new Error("Pilih ruas jalan yang terdampak terlebih dahulu.");
      }
      if (action === "REJECTED" && !note.trim()) {
        throw new Error("Catatan penolakan wajib diisi agar relawan mengetahui alasannya.");
      }
      await request(`/api/reports/${selected.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action,
          edge_id: chosenEdge,
          note: note.trim(),
        }),
      });
      setFeedback({
        kind: "success",
        text:
          action === "VERIFIED"
            ? "Laporan terverifikasi. Ruas ditandai putus pada perhitungan peta."
            : action === "REJECTED"
              ? "Laporan ditolak dengan catatan koordinator."
              : "Ruas ditandai sudah dibuka kembali. Peta diperbarui.",
      });
      setNote("");
      setEdgeId("");
      await Promise.all([res.reload(), refresh()]);
    } catch (e) {
      setFeedback({ kind: "danger", text: message(e) });
    } finally {
      setBusy(false);
    }
  }

  const regionName = (id: number) => data?.regions.find((r) => r.id === id)?.name ?? `Wilayah #${id}`;
  const previewEdge = effectiveEdgeId ? [Number(effectiveEdgeId)] : selected?.edge_id ? [selected.edge_id] : [];

  return (
    <>
      <PageTitle
        title="Verifikasi laporan lapangan"
        description="Tinjau bukti foto, tautkan laporan ke ruas jaringan jalan yang tepat, lalu putuskan verifikasi, penolakan, atau pembukaan kembali ruas."
        action={
          <Button
            variant="secondary"
            size="lg"
            leadingIcon={<RefreshCw size={16} />}
            loading={res.loading}
            onClick={() => void res.reload()}
          >
            Muat ulang antrean
          </Button>
        }
      />

      {feedback && (
        <div className="mb-5">
          <AlertBanner variant={feedback.kind} title={feedback.kind === "success" ? "Keputusan tersimpan" : "Aksi belum berhasil"} dismissible onOpenChange={(open) => !open && setFeedback(null)}>
            {feedback.text}
          </AlertBanner>
        </div>
      )}

      <div className="mb-5">
        <Tabs
          label="Status antrean laporan"
          variant="pill"
          value={status}
          onValueChange={(next) => {
            setStatus(next);
            setPage(1);
            setSelectedId(null);
            setEdgeId("");
            setNote("");
            setShowPhoto(false);
          }}
          items={[
            { value: "PENDING", label: "Menunggu verifikasi" },
            { value: "VERIFIED", label: "Terverifikasi (aktif)" },
            { value: "RESOLVED", label: "Sudah dibuka kembali" },
            { value: "REJECTED", label: "Ditolak" },
            { value: "ALL", label: "Semua" },
          ]}
        />
      </div>

      {res.loading && !res.data ? (
        <Panel>
          <SkeletonLayout layout="list" rows={5} label="Memuat antrean verifikasi" />
        </Panel>
      ) : res.error ? (
        <Panel>
          <EmptyState
            variant="error"
            title="Antrean laporan gagal dimuat"
            description={res.error}
            primaryAction={{ label: "Coba kembali", onClick: () => void res.reload(), loading: res.loading }}
          />
        </Panel>
      ) : !rows.length ? (
        <Panel>
          <EmptyState
            variant="no-results"
            meta="Antrean kosong"
            title="Tidak ada laporan pada antrean ini"
            description="Semua laporan pada status terpilih sudah ditangani atau belum ada laporan masuk."
          />
        </Panel>
      ) : (
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
          <Panel className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Daftar laporan</h2>
              <Badge tone="neutral" size="sm">
                {number(total)} total
              </Badge>
            </div>
            <AnimatedList
              items={rows.map((report) => ({
                id: report.id,
                title: TYPE_LABEL[report.report_type],
                description: `${regionName(report.region_id)} · ${report.description}`,
                meta: dateTime(report.created_at),
                badge: <StatusBadge status={report.status} />,
                data: report,
              }))}
              selectedIndex={rows.findIndex((r) => r.id === selected?.id)}
              onItemSelect={(item) => {
                if (item.data) selectReport(item.data);
              }}
              animation="pop"
              maxHeight={520}
              radius={14}
              gap={8}
              stagger={0.04}
              fadeSize={44}
              showGradients
              displayScrollbar
              selectOnHover={false}
              enableArrowNavigation
            />
            {total > 50 && (
              <div className="pt-2">
                <Pagination
                  variant="compact"
                  total={total}
                  page={page}
                  pageSize={50}
                  pageSizes={[]}
                  locale="id-ID"
                  onPageChange={(p) => {
                    setPage(p);
                    setSelectedId(null);
                  }}
                />
              </div>
            )}
          </Panel>

          {selected && (
            <Panel className="min-w-0 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold">{TYPE_LABEL[selected.report_type]}</h2>
                    <StatusBadge status={selected.status} />
                  </div>
                  <p className="mt-1 text-xs text-fg-muted">
                    {regionName(selected.region_id)} · Dicatat {dateTime(selected.captured_at)} · Diterima{" "}
                    {dateTime(selected.created_at)}
                  </p>
                </div>
                <span className="max-w-full break-all font-mono text-xs text-fg-muted tabular-nums">
                  {selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)}
                </span>
              </div>

              <div className="rounded-[14px] bg-subtle p-4 text-sm leading-6 text-fg">{selected.description}</div>

              <div className="h-[300px]">
                <MapView
                  point={{ latitude: selected.latitude, longitude: selected.longitude }}
                  routeEdges={previewEdge}
                />
              </div>

              {selected.photo_path && (
                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Camera size={15} />}
                    onClick={() => setShowPhoto((v) => !v)}
                  >
                    {showPhoto ? "Sembunyikan foto bukti" : "Tampilkan foto bukti (privat)"}
                  </Button>
                  {showPhoto && (
                    <div className="overflow-hidden rounded-[14px] bg-subtle p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/reports/${selected.id}/photo`}
                        alt="Foto kondisi jalan dari pelapor"
                        className="max-h-80 rounded-[10px] object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {selected.status === "PENDING" && (
                <div className="space-y-4 border-t border-[var(--border-soft)] pt-4">
                  <Select
                    label="Tautkan ke ruas jaringan jalan (wajib untuk verifikasi)"
                    value={effectiveEdgeId}
                    onChange={(e) => setEdgeId(e.target.value)}
                  >
                    <option value="">Pilih ruas terdekat…</option>
                    {nearestEdges.map(({ edge, distance }) => (
                      <option key={edge.id} value={edge.id}>
                        {edge.name ?? `Ruas #${edge.id}`} ({edge.highway_type}) · ~{number(distance)} m
                      </option>
                    ))}
                  </Select>

                  <Textarea
                    label="Catatan koordinator"
                    hint="Wajib diisi jika menolak laporan; opsional saat memverifikasi."
                    value={note}
                    onValueChange={setNote}
                    maxLength={500}
                    minRows={3}
                  />

                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="primary"
                      size="lg"
                      leadingIcon={<CheckCircle2 size={17} />}
                      loading={busy}
                      disabled={!nearestEdges.length}
                      onClick={() => void submitAction("VERIFIED")}
                    >
                      {selected.report_type === "PASSABLE" || selected.report_type === "UNABLE_TO_CHECK"
                        ? "Catat hasil pemeriksaan"
                        : "Verifikasi & tandai putus"}
                    </Button>
                    <Button
                      variant="secondary"
                      size="lg"
                      leadingIcon={<XCircle size={17} />}
                      loading={busy}
                      onClick={() => void submitAction("REJECTED")}
                    >
                      Tolak laporan
                    </Button>
                  </div>
                </div>
              )}

              {selected.status === "VERIFIED" &&
                selected.report_type !== "PASSABLE" &&
                selected.report_type !== "UNABLE_TO_CHECK" && (
                <div className="space-y-4 border-t border-[var(--border-soft)] pt-4">
                  <p className="text-sm text-fg-muted">
                    Ruas terblokir saat ini:{" "}
                    <strong className="text-fg">
                      {data?.edges.find((e) => e.id === selected.edge_id)?.name ?? `Ruas #${selected.edge_id}`}
                    </strong>
                  </p>
                  <Button
                    variant="primary"
                    size="lg"
                    leadingIcon={<RotateCcw size={17} />}
                    loading={busy}
                    onClick={() => void submitAction("RESOLVED")}
                  >
                    Tandai ruas sudah dibuka kembali
                  </Button>
                </div>
              )}

              {(selected.status === "REJECTED" || selected.status === "RESOLVED") && selected.review_note && (
                <AlertBanner variant="info" title="Catatan keputusan terakhir">
                  {selected.review_note}
                </AlertBanner>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
