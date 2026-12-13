"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MapPin, Navigation, Route } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Button } from "./uistacks/button";
import { Input } from "./uistacks/input";
import { Attribution, DataGate, ModeControl, PageTitle, Panel, Select } from "./common";
import { MapView } from "./map-view";
import { useApp } from "./providers";
import { FACILITY_LABEL, number, type Point } from "@/lib/domain";
import { message, request } from "@/lib/client";

type RouteResult = {
  edge_ids?: number[];
  distance_m?: number;
  minutes?: number;
  origin_snap_m?: number;
  destination_snap_m?: number;
  blocked_on_baseline?: boolean;
  error?: string;
};

export function LogisticsRouteView({ initialVillageId }: { initialVillageId?: number }) {
  const { data, mode } = useApp();
  const [fromLat, setFromLat] = useState("");
  const [fromLng, setFromLng] = useState("");
  const [toLat, setToLat] = useState("");
  const [toLng, setToLng] = useState("");
  const [pickTarget, setPickTarget] = useState<"origin" | "destination">("origin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<RouteResult | null>(null);

  useEffect(() => {
    if (!data || !initialVillageId) return;
    const village = data.villages.find((v) => v.id === initialVillageId);
    if (village && !toLat && !toLng) {
      setToLat(village.latitude.toFixed(6));
      setToLng(village.longitude.toFixed(6));
    }
  }, [data, initialVillageId, toLat, toLng]);

  const activeFacilities = (data?.facilities ?? []).filter((f) => f.is_active);
  const villages = data?.villages ?? [];

  function selectOriginFacility(id: string) {
    const facility = activeFacilities.find((f) => String(f.id) === id);
    if (!facility) return;
    setFromLat(facility.latitude.toFixed(6));
    setFromLng(facility.longitude.toFixed(6));
  }

  function selectDestinationVillage(id: string) {
    const village = villages.find((v) => String(v.id) === id);
    if (!village) return;
    setToLat(village.latitude.toFixed(6));
    setToLng(village.longitude.toFixed(6));
  }

  function handleMapPick(p: Point) {
    if (pickTarget === "origin") {
      setFromLat(p.latitude.toFixed(6));
      setFromLng(p.longitude.toFixed(6));
    } else {
      setToLat(p.latitude.toFixed(6));
      setToLng(p.longitude.toFixed(6));
    }
  }

  async function compute(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const params = new URLSearchParams({
        kind: "route",
        mode,
        fromLat,
        fromLng,
        toLat,
        toLng,
      });
      const response = await request<RouteResult>(`/api/analysis?${params.toString()}`);
      if (response.error) {
        setError(response.error);
      } else {
        setResult(response);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  const focusPoint: Point | null =
    pickTarget === "destination" && toLat && toLng
      ? { latitude: Number(toLat), longitude: Number(toLng) }
      : fromLat && fromLng
        ? { latitude: Number(fromLat), longitude: Number(fromLng) }
        : null;

  return (
    <>
      <PageTitle
        title="Rute logistik roda empat"
        description="Hitung rute pada jaringan jalan yang menghindari ruas terkonfirmasi putus (dan zona berpotensi terdampak pada mode perkiraan)."
        action={<ModeControl />}
      />

      <DataGate>
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
          <Panel className="space-y-5">
            <form onSubmit={compute} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Navigation size={18} strokeWidth={1.5} /> Titik asal & tujuan
                </h2>
                <div className="flex gap-1 rounded-full bg-subtle p-1" role="group" aria-label="Target klik peta">
                  <Button
                    type="button"
                    size="sm"
                    variant={pickTarget === "origin" ? "secondary" : "ghost"}
                    onClick={() => setPickTarget("origin")}
                  >
                    Pilih asal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={pickTarget === "destination" ? "secondary" : "ghost"}
                    onClick={() => setPickTarget("destination")}
                  >
                    Pilih tujuan
                  </Button>
                </div>
              </div>

              <div className="space-y-3 rounded-[14px] bg-subtle p-3.5">
                <Select
                  label="Asal dari fasilitas vital (opsional)"
                  defaultValue=""
                  onChange={(e) => selectOriginFacility(e.target.value)}
                >
                  <option value="">Pilih posko / puskesmas / RSUD…</option>
                  {activeFacilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {FACILITY_LABEL[f.type]} · {f.name}
                    </option>
                  ))}
                </Select>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    label="Lintang asal"
                    type="number"
                    step="any"
                    required
                    value={fromLat}
                    onValueChange={setFromLat}
                  />
                  <Input
                    label="Bujur asal"
                    type="number"
                    step="any"
                    required
                    value={fromLng}
                    onValueChange={setFromLng}
                  />
                </div>
              </div>

              <div className="space-y-3 rounded-[14px] bg-subtle p-3.5">
                <Select
                  label="Tujuan ke desa (opsional)"
                  defaultValue={initialVillageId ? String(initialVillageId) : ""}
                  onChange={(e) => selectDestinationVillage(e.target.value)}
                >
                  <option value="">Pilih desa tujuan…</option>
                  {villages.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </Select>
                <div className="grid grid-cols-2 gap-2.5">
                  <Input
                    label="Lintang tujuan"
                    type="number"
                    step="any"
                    required
                    value={toLat}
                    onValueChange={setToLat}
                  />
                  <Input
                    label="Bujur tujuan"
                    type="number"
                    step="any"
                    required
                    value={toLng}
                    onValueChange={setToLng}
                  />
                </div>
              </div>

              {error && (
                <AlertBanner variant="danger" title="Rute tidak tersedia">
                  {error}
                </AlertBanner>
              )}

              <Button type="submit" size="xl" className="w-full" loading={busy} leadingIcon={<Route size={17} />}>
                Hitung rute logistik
              </Button>
            </form>

            {result && !result.error && (
              <div className="space-y-3 border-t border-[var(--border-soft)] pt-4">
                <h3 className="text-sm font-semibold">
                  Hasil perhitungan {mode === "estimated" ? "(mode perkiraan)" : "(mode terkonfirmasi)"}
                </h3>
                {result.blocked_on_baseline && (
                  <AlertBanner variant="warning" title="Rute dialihkan dari jalur normal">
                    Jalur terpendek normal terhalang blokir aktif. Rute yang ditampilkan menghindari ruas terblokir tersebut.
                  </AlertBanner>
                )}
                <dl className="detail-list">
                  <div>
                    <dt>Jarak tempuh</dt>
                    <dd className="tabular-nums">{((result.distance_m ?? 0) / 1000).toFixed(1)} km</dd>
                  </div>
                  <div>
                    <dt>Estimasi waktu</dt>
                    <dd className="tabular-nums">{number(result.minutes ?? 0)} menit</dd>
                  </div>
                  <div>
                    <dt>Jumlah segmen ruas</dt>
                    <dd className="tabular-nums">{number(result.edge_ids?.length ?? 0)} ruas</dd>
                  </div>
                  <div>
                    <dt>Snap asal / tujuan</dt>
                    <dd className="tabular-nums">
                      {number(result.origin_snap_m ?? 0)} m / {number(result.destination_snap_m ?? 0)} m
                    </dd>
                  </div>
                </dl>
                <p className="text-xs leading-5 text-fg-muted">
                  Estimasi waktu menggunakan kecepatan rata-rata kelas jalan. Selalu konfirmasi kondisi lapangan sebelum keberangkatan armada.
                </p>
              </div>
            )}
          </Panel>

          <div className="space-y-3">
            <div className="h-[54dvh] min-h-[360px] sm:h-[560px]">
              <MapView
                point={focusPoint}
                onPick={handleMapPick}
                routeEdges={result?.edge_ids ?? []}
              />
            </div>
            <p className="flex items-center gap-2 text-xs text-fg-muted">
              <MapPin size={14} /> Klik peta untuk mengisi koordinat{" "}
              <strong className="text-fg">{pickTarget === "origin" ? "titik asal" : "titik tujuan"}</strong>.
            </p>
          </div>
        </div>

        <div className="mt-5">
          <Attribution />
        </div>
      </DataGate>
    </>
  );
}
