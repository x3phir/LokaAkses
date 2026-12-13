"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Camera, ClipboardCheck, MapPin, Send } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { Input } from "./uistacks/input";
import { RadioGroup } from "./uistacks/radio-group";
import { Textarea } from "./uistacks/textarea";
import { DataGate, Notice, PageTitle, Panel, Select } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { message, request, RequestError } from "@/lib/client";
import type { InspectionRequest, ReportType } from "@/lib/domain";
import { nearestEdgesToPoint } from "@/lib/graph";
import { cachedInspections, enqueue, reportForm } from "@/lib/offline";
import { reportSchema } from "@/lib/validation";

export type ReportFormInitial = {
  inspectionId?: string;
  edgeId?: number;
  regionId?: number;
  lat?: number;
  lng?: number;
};

type OutcomeChoice = "PASSABLE" | "BLOCKED" | "UNABLE_TO_CHECK";

function nearestRegionId(latitude: number, longitude: number, villages: { region_id: number; latitude: number; longitude: number }[]) {
  let nearest: { id: number; distance: number } | null = null;
  for (const village of villages) {
    const distance = (village.latitude - latitude) ** 2 + (village.longitude - longitude) ** 2;
    if (!nearest || distance < nearest.distance) nearest = { id: village.region_id, distance };
  }
  return nearest?.id;
}

export function ReportForm({ initial }: { initial?: ReportFormInitial }) {
  const { data, profile, offline } = useApp();
  const [regionId, setRegionId] = useState(initial?.regionId ? String(initial.regionId) : "");
  const [outcome, setOutcome] = useState<OutcomeChoice>(initial?.inspectionId ? "PASSABLE" : "BLOCKED");
  const [blockedSubtype, setBlockedSubtype] = useState<"ROAD_BLOCKED" | "BRIDGE_COLLAPSED">("ROAD_BLOCKED");
  const [description, setDescription] = useState("");
  const [lat, setLat] = useState(initial?.lat !== undefined ? initial.lat.toFixed(6) : "");
  const [lng, setLng] = useState(initial?.lng !== undefined ? initial.lng.toFixed(6) : "");
  const [taskInfo, setTaskInfo] = useState<InspectionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const draft = useRef<{ id: string; captured: string } | null>(null);

  // Load linked inspection task context (online or from IndexedDB offline cache)
  useEffect(() => {
    const taskId = initial?.inspectionId;
    if (!taskId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await request<{ rows: InspectionRequest[] }>("/api/inspections");
        const found = res.rows.find((r) => r.id === taskId) ?? null;
        if (!cancelled && found) {
          setTaskInfo(found);
          if (!regionId) setRegionId(String(found.region_id));
          if (!lat && !lng) {
            setLat(found.latitude.toFixed(6));
            setLng(found.longitude.toFixed(6));
          }
        }
      } catch {
        const cached = await cachedInspections().catch(() => undefined);
        const found = cached?.rows.find((r) => r.id === taskId) ?? null;
        if (!cancelled && found) {
          setTaskInfo(found);
          if (!regionId) setRegionId(String(found.region_id));
          if (!lat && !lng) {
            setLat(found.latitude.toFixed(6));
            setLng(found.longitude.toFixed(6));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.inspectionId]);

  // If edgeId was passed without explicit lat/lng, auto-fill midpoint & region from graph
  useEffect(() => {
    if (!data || !initial?.edgeId) return;
    const edge = data.edges.find((e) => e.id === initial.edgeId);
    if (!edge) return;
    if (!regionId) setRegionId(String(edge.region_id));
    if (!lat && !lng && edge.geometry.coordinates.length) {
      const mid = edge.geometry.coordinates[Math.floor(edge.geometry.coordinates.length / 2)];
      setLat(mid[1].toFixed(6));
      setLng(mid[0].toFixed(6));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, initial?.edgeId]);

  const point = useMemo(
    () =>
      lat !== "" &&
      lng !== "" &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng)) &&
      Math.abs(Number(lat)) <= 90 &&
      Math.abs(Number(lng)) <= 180
        ? { latitude: Number(lat), longitude: Number(lng) }
        : null,
    [lat, lng]
  );

  useEffect(() => {
    if (!point || regionId || !data?.villages.length) return;
    const region = nearestRegionId(point.latitude, point.longitude, data.villages);
    if (region) setRegionId(String(region));
  }, [data, point, regionId]);

  const nearest = useMemo(
    () => (point && data?.edges.length ? nearestEdgesToPoint(point, data.edges, 1)[0] ?? null : null),
    [point, data]
  );

  const targetEdgeId = taskInfo?.edge_id ?? initial?.edgeId ?? nearest?.edge.id;
  const targetEdge = targetEdgeId ? data?.edges.find((e) => e.id === targetEdgeId) : null;

  const effectiveReportType: ReportType =
    outcome === "PASSABLE"
      ? "PASSABLE"
      : outcome === "UNABLE_TO_CHECK"
        ? "UNABLE_TO_CHECK"
        : blockedSubtype;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    draft.current ??= { id: crypto.randomUUID(), captured: new Date().toISOString() };
    form.set("client_uuid", draft.current.id);
    form.set("captured_at", draft.current.captured);
    form.set("report_type", effectiveReportType);
    if (targetEdgeId) form.set("edge_id", String(targetEdgeId));
    if (initial?.inspectionId) form.set("inspection_id", initial.inspectionId);

    try {
      const payload = reportSchema.parse(Object.fromEntries(form));
      const raw = form.get("photo");
      const photo = raw instanceof File && raw.size ? raw : null;
      if (photo && photo.size > 5 * 1024 * 1024) throw new Error("Foto maksimal 5 MB.");

      const fields = Object.fromEntries(
        Object.entries(payload)
          .filter(([, v]) => v !== undefined)
          .map(([key, value]) => [key, String(value)])
      );
      const item = {
        owner_id: profile.id,
        client_uuid: payload.client_uuid,
        fields,
        photo,
        created_at: payload.captured_at,
      };

      const successMsg =
        payload.report_type === "PASSABLE"
          ? "Hasil pemeriksaan tercatat: kendaraan roda empat bisa lewat. Status peta publik tetap terbuka."
          : payload.report_type === "UNABLE_TO_CHECK"
            ? "Catatan pemeriksaan tersimpan: lokasi belum bisa diperiksa dan tetap berada di daftar pantauan posko."
            : "Laporan gangguan akses terkirim dan menunggu verifikasi koordinator sebelum mengubah peta publik.";

      if (offline) {
        await enqueue(item);
        setDone(
          "Hasil pemeriksaan tersimpan secara offline di perangkat ini dan akan dikirim otomatis saat koneksi pulih."
        );
      } else {
        try {
          await request("/api/reports", { method: "POST", body: reportForm(item) });
          setDone(successMsg);
        } catch (e) {
          if (e instanceof RequestError) throw e;
          await enqueue(item);
          setDone(
            "Koneksi terputus saat mengirim. Hasil pemeriksaan disimpan di antrean perangkat dan akan dikirim saat online."
          );
        }
      }
      draft.current = null;
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle
        title={initial?.inspectionId ? "Catat hasil pemeriksaan lapangan" : "Laporkan kondisi akses"}
        description="Catat hasil pengecekan ruas jalan (bisa dilalui roda empat, akses terputus, atau belum bisa diperiksa). Tersimpan saat offline; gangguan hanya masuk peta publik setelah diverifikasi Koordinator."
        action={
          <Link href="/relawan/pemeriksaan" className="link-button">
            <ClipboardCheck size={16} /> Daftar pemeriksaan
          </Link>
        }
      />

      <DataGate>
        {!initial?.inspectionId && profile?.role === "responder" && !done && (
          <div className="mb-5">
            <AlertBanner variant="warning" title="Pilih kandidat ruas dari daftar pemeriksaan">
              Relawan memvalidasi kandidat ruas yang dihasilkan sistem dari data geohazard MAGMA. Buka daftar pemeriksaan dan pilih tugas sebelum mengirim hasil lapangan.
            </AlertBanner>
          </div>
        )}
        {taskInfo && !done && (
          <div className="mb-5">
            <AlertBanner
              variant="info"
              title={`Tugas pemeriksaan: ${taskInfo.edge_name ?? `Ruas #${taskInfo.edge_id}`}`}
            >
              <span className="block">{taskInfo.reason}</span>
              <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {taskInfo.magma_unsur && (
                  <Badge tone="warning" size="sm">
                    Kerentanan MAGMA: {taskInfo.magma_unsur}
                  </Badge>
                )}
                <span>
                  Diminta oleh {taskInfo.requested_by_name} · Koordinat target{" "}
                  <strong className="font-mono tabular-nums">
                    {taskInfo.latitude.toFixed(5)}, {taskInfo.longitude.toFixed(5)}
                  </strong>
                </span>
              </span>
            </AlertBanner>
          </div>
        )}

        {done ? (
          <Panel className="space-y-4">
            <h2 className="text-xl font-semibold">Catatan lapangan tersimpan</h2>
            <p className="text-sm leading-6 text-fg-muted">{done}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/relawan/pemeriksaan" className="link-button primary">
                Kembali ke daftar pemeriksaan
              </Link>
              <Link href="/relawan/laporan-saya" className="link-button">
                Lihat laporan saya
              </Link>
              <Button
                variant="secondary"
                onClick={() => {
                  setDone("");
                  setDescription("");
                }}
              >
                Catat lokasi lain
              </Button>
            </div>
          </Panel>
        ) : (
          <form onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-2">
            <Panel className="space-y-5">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <MapPin size={20} /> Hasil pengamatan akses roda empat
              </h2>

              <Select
                label="Wilayah administratif"
                disabled
                value={regionId}
              >
                <option value="" disabled>
                  Klik peta untuk menentukan wilayah
                </option>
                {data?.regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
              <input type="hidden" name="region_id" value={regionId} required />
              <p className="-mt-3 text-xs text-fg-muted">Terisi otomatis berdasarkan titik yang Anda pilih di peta.</p>

              <RadioGroup
                label="Kondisi kendaraan roda empat di lokasi"
                description="Pilih hasil pemeriksaan faktual di lapangan. Laporan gangguan akan diverifikasi Koordinator."
                layout="cards"
                value={outcome}
                onValueChange={(v) => setOutcome(v as OutcomeChoice)}
                options={[
                  {
                    value: "PASSABLE",
                    label: "Roda empat bisa lewat",
                    description:
                      "Ruas sudah diperiksa dan dapat dilalui kendaraan logistik/roda empat. Tidak memblokir peta.",
                  },
                  {
                    value: "BLOCKED",
                    label: "Akses terputus",
                    description:
                      "Badan jalan tertutup material, amblas, atau jembatan putus. Masuk antrean verifikasi Koordinator.",
                  },
                  {
                    value: "UNABLE_TO_CHECK",
                    label: "Belum bisa diperiksa",
                    description:
                      "Tim belum dapat mencapai titik pemeriksaan karena cuaca, keamanan, atau hambatan di jalur menuju lokasi.",
                  },
                ]}
              />

              {outcome === "BLOCKED" && (
                <Select
                  label="Jenis gangguan akses terputus"
                  value={blockedSubtype}
                  onChange={(e) =>
                    setBlockedSubtype(e.target.value as "ROAD_BLOCKED" | "BRIDGE_COLLAPSED")
                  }
                >
                  <option value="ROAD_BLOCKED">Jalan tertutup / terputus</option>
                  <option value="BRIDGE_COLLAPSED">Jembatan rusak / ambles</option>
                </Select>
              )}

              <Textarea
                name="description"
                label="Catatan pengamatan lapangan"
                hint="Jelaskan kondisi badan jalan, lebar akses tersisa, atau patokan lokasi (10–500 karakter)."
                required
                minLength={10}
                maxLength={500}
                minRows={4}
                value={description}
                onValueChange={setDescription}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Lintang"
                  name="latitude"
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  required
                  value={lat}
                  onValueChange={setLat}
                />
                <Input
                  label="Bujur"
                  name="longitude"
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  required
                  value={lng}
                  onValueChange={setLng}
                />
              </div>

              <label className="block rounded-[16px] bg-subtle p-4 text-sm">
                <span className="mb-2 flex items-center gap-2 font-medium">
                  <Camera size={18} /> Foto bukti pemeriksaan (opsional)
                </span>
                <span className="mb-3 block text-xs text-fg-muted">
                  JPEG, PNG, WebP · maksimal 5 MB. Foto bersifat privat untuk verifikasi posko.
                </span>
                <input
                  type="file"
                  name="photo"
                  accept="image/jpeg,image/png,image/webp"
                  className="w-full text-xs"
                />
              </label>

              {error && <Notice error>{error}</Notice>}
              {offline && (
                <Notice>
                  Perangkat sedang offline. Hasil pemeriksaan akan disimpan di antrean lokal perangkat ini.
                </Notice>
              )}

              <Button
                type="submit"
                size="xl"
                className="w-full"
                leadingIcon={<Send />}
                loading={busy}
              >
                {offline ? "Simpan ke antrean offline" : "Simpan hasil pemeriksaan"}
              </Button>
            </Panel>

            <div className="space-y-3">
              <div className="h-[52dvh] min-h-[340px] sm:h-[520px]">
                <MapView
                  point={point}
                  routeEdges={targetEdgeId ? [targetEdgeId] : []}
                  showRegionPins
                  onPick={(p) => {
                    setLat(p.latitude.toFixed(6));
                    setLng(p.longitude.toFixed(6));
                    const region = nearestRegionId(p.latitude, p.longitude, data?.villages ?? []);
                    if (region) setRegionId(String(region));
                  }}
                />
              </div>
              {targetEdge ? (
                <p className="rounded-[12px] bg-subtle px-3 py-2 text-xs text-fg">
                  Ruas terkait:{" "}
                  <strong>{targetEdge.name ?? `Ruas #${targetEdge.id}`}</strong>
                  {nearest && nearest.edge.id === targetEdge.id
                    ? ` (~${Math.round(nearest.distance)} m dari titik)`
                    : ""}
                </p>
              ) : (
                nearest && (
                  <p className="rounded-[12px] bg-subtle px-3 py-2 text-xs text-fg">
                    Ruas terdekat dari titik Anda:{" "}
                    <strong>{nearest.edge.name ?? `Ruas #${nearest.edge.id}`}</strong> (~
                    {Math.round(nearest.distance)} m)
                  </p>
                )
              )}
              <p className="text-xs leading-5 text-fg-muted">
                Ketuk peta, gunakan tombol lokasi perangkat, atau isi koordinat secara manual.
              </p>
            </div>
          </form>
        )}
      </DataGate>
    </>
  );
}
