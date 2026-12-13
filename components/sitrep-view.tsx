"use client";

import { useState } from "react";
import { FileDown, FileSpreadsheet, FileText } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Button } from "./uistacks/button";
import { StatCard } from "./uistacks/stat-card";
import { Attribution, DataGate, ModeControl, PageTitle, Panel, Select } from "./common";
import { useApp } from "./providers";
import { DISCLAIMER, number } from "@/lib/domain";
import { message } from "@/lib/client";

export function SitrepView() {
  const { data, analysis, mode } = useApp();
  const [regionId, setRegionId] = useState("");
  const [csvKind, setCsvKind] = useState<"villages" | "blockages" | "priority">("villages");
  const [busy, setBusy] = useState<"pdf" | "csv" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const villages = (analysis?.villages ?? []).filter((v) => !regionId || String(v.region_id) === regionId);
  const isolatedCount = villages.filter((v) => v.status === "ISOLATED").length;
  const detourCount = villages.filter((v) => v.status === "DETOUR").length;
  const normalCount = villages.filter((v) => v.status === "NORMAL").length;

  async function download(format: "pdf" | "csv") {
    setBusy(format);
    setError("");
    setDone("");
    try {
      const params = new URLSearchParams({ mode, format });
      if (format === "csv") params.set("csvKind", csvKind);
      if (regionId) params.set("regionId", regionId);
      const response = await fetch(`/api/sitrep?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Berkas SitRep gagal dibuat." }));
        throw new Error(body.error ?? "Berkas SitRep gagal dibuat.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const disposition = response.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      anchor.href = url;
      anchor.download = match?.[1] ?? `lokaakses-sitrep-${mode}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setDone(
        format === "pdf"
          ? "Dokumen PDF SitRep berhasil diunduh dan tercatat pada log aktivitas."
          : "Berkas CSV SitRep (terlindung dari formula injection) berhasil diunduh dan tercatat pada log aktivitas."
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageTitle
        title="Ekspor laporan situasi (SitRep)"
        description="Buat ringkasan PDF resmi untuk briefing posko: kondisi konektivitas desa, prioritas pembukaan ruas, status kesegaran data MAGMA, dan penafian resmi."
        action={<ModeControl />}
      />

      <DataGate>
        <div className="mb-5">
          <AlertBanner variant="info" title="Isi dokumen SitRep">
            PDF dihasilkan langsung di server dari kondisi database saat ini. Mode <strong>{mode === "confirmed" ? "Terkonfirmasi" : "Perkiraan"}</strong> sedang aktif; setiap ekspor dicatat ke log audit koordinator.
          </AlertBanner>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard
                label="Terisolasi total"
                value={isolatedCount}
                unit="desa"
                format={number}
                share={villages.length > 0 ? (isolatedCount / villages.length) * 100 : 0}
                description="cakupan terpilih"
                dither={{ src: "/stat-dither.svg", color: "var(--danger)" }}
              />
              <StatCard
                label="Akses terbatas"
                value={detourCount}
                unit="desa"
                format={number}
                share={villages.length > 0 ? (detourCount / villages.length) * 100 : 0}
                description="memutar"
                dither={{ src: "/stat-dither.svg", color: "var(--warning)" }}
              />
              <StatCard
                label="Akses normal"
                value={normalCount}
                unit="desa"
                format={number}
                share={villages.length > 0 ? (normalCount / villages.length) * 100 : 0}
                description="terhubung normal"
                dither={{ src: "/stat-dither.svg", color: "var(--success)" }}
              />
              <StatCard
                label="Ruas putus"
                value={analysis?.confirmed.length ?? 0}
                unit="ruas"
                format={number}
                description="terverifikasi aktif"
                dither={{ src: "/stat-dither.svg", color: "var(--danger)" }}
              />
            </div>

            <Panel className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <FileText size={18} strokeWidth={1.5} /> Ringkasan komponen PDF
              </h2>
              <ul className="space-y-2 text-sm leading-6 text-fg-muted">
                <li>1. Metadata waktu pembuatan (WIB), koordinator pembuat, cakupan wilayah, mode perhitungan, dan penafian: <em className="text-fg">{DISCLAIMER}</em></li>
                <li>2. Rekap jumlah desa terisolasi total, akses terbatas, normal, tidak terhitung, serta estimasi batas bawah penduduk terdampak.</li>
                <li>3. Daftar desa terisolasi total (hingga 25 teratas berdasarkan penduduk) dan desa akses terbatas (hingga 20 berdasarkan tambahan jarak).</li>
                <li>4. Urutan prioritas pemulihan hingga 5 ruas terverifikasi beserta dampak desa, penduduk, dan penghematan jarak memutar.</li>
                <li>5. Status snapshot data resmi MAGMA Indonesia beserta indikator kesegaran dan atribusi PVMBG.</li>
              </ul>
            </Panel>
          </div>

          <Panel className="space-y-5">
            <h2 className="text-base font-semibold">Pengaturan ekspor</h2>
            <Select label="Cakupan wilayah" value={regionId} onChange={(e) => setRegionId(e.target.value)}>
              <option value="">Seluruh Koridor Cisarua</option>
              {data?.regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>

            {error && (
              <AlertBanner variant="danger" title="Ekspor gagal">
                {error}
              </AlertBanner>
            )}
            {done && (
              <AlertBanner variant="success" title="Ekspor selesai">
                {done}
              </AlertBanner>
            )}

            <Button
              variant="primary"
              size="xl"
              className="w-full"
              loading={busy === "pdf"}
              disabled={busy !== null}
              leadingIcon={<FileDown size={18} />}
              onClick={() => void download("pdf")}
            >
              Unduh PDF SitRep
            </Button>

            <div className="space-y-3 border-t border-[var(--border-soft)] pt-4">
              <Select
                label="Ekspor tabel CSV (lanjutan)"
                value={csvKind}
                onChange={(e) => setCsvKind(e.target.value as "villages" | "blockages" | "priority")}
              >
                <option value="villages">Status konektivitas desa</option>
                <option value="blockages">Daftar ruas terblokir / terdampak</option>
                <option value="priority">Urutan prioritas pemulihan</option>
              </Select>
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                loading={busy === "csv"}
                disabled={busy !== null}
                leadingIcon={<FileSpreadsheet size={17} />}
                onClick={() => void download("csv")}
              >
                Unduh CSV
              </Button>
            </div>
          </Panel>
        </div>

        <div className="mt-5">
          <Attribution />
        </div>
      </DataGate>
    </>
  );
}
