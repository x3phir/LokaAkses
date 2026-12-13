"use client";

import { useEffect, useState } from "react";
import { Layers, Mountain, RotateCcw, Sun, X } from "lucide-react";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { Input } from "./uistacks/input";
import { Switch } from "./uistacks/switch";
import { Tabs } from "./uistacks/tabs";
import { DISCLAIMER, SOURCE } from "@/lib/domain";
import {
  BASEMAPS,
  DEFAULT_MAGMA_WMS,
  DEFAULT_TERRAIN,
  MAGMA_WMS_PRESETS,
  type BasemapId,
  type MagmaWmsConfig,
  type MapLayersState,
  type TerrainConfig,
  type TerrainMode,
} from "@/lib/map-layers";

const COMPASS_PRESETS = [
  { label: "BL 315°", value: 315 },
  { label: "TL 45°", value: 45 },
  { label: "BD 225°", value: 225 },
  { label: "T 90°", value: 90 },
];

export function MapLayersPanel({
  layers,
  onChange,
  onClose,
  hasHazards,
  hasBoundaries,
  hazardStale,
  wmsError,
}: {
  layers: MapLayersState;
  onChange: (patch: Partial<MapLayersState>) => void;
  onClose: () => void;
  hasHazards: boolean;
  hasBoundaries: boolean;
  hazardStale: boolean;
  wmsError?: string;
}) {
  const primaryMaps = BASEMAPS.filter((b) => b.group === "utama");
  const extraMaps = BASEMAPS.filter((b) => b.group === "tambahan");

  const [wmsWorkspaces, setWmsWorkspaces] = useState<string[] | null>(null);
  const [wmsDraftLayer, setWmsDraftLayer] = useState(layers.magmaWms.layerName);
  const [legendFailed, setLegendFailed] = useState(false);

  useEffect(() => {
    setWmsDraftLayer(layers.magmaWms.layerName);
    setLegendFailed(false);
  }, [layers.magmaWms.layerName]);

  useEffect(() => {
    if (!layers.magmaWms.enabled || wmsWorkspaces !== null) return;
    let cancelled = false;
    fetch("/api/magma/wms?mode=catalog")
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { workspaces?: string[] } | null) => {
        if (!cancelled && body && Array.isArray(body.workspaces)) {
          setWmsWorkspaces(body.workspaces);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [layers.magmaWms.enabled, wmsWorkspaces]);

  function patchTerrain(patch: Partial<TerrainConfig>) {
    onChange({ terrain: { ...layers.terrain, ...patch } });
  }

  function patchMagmaWms(patch: Partial<MagmaWmsConfig>) {
    onChange({ magmaWms: { ...layers.magmaWms, ...patch } });
  }

  function applyCustomWmsLayer() {
    const cleaned = wmsDraftLayer.trim();
    if (!cleaned || !/^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+$/.test(cleaned)) return;
    setLegendFailed(false);
    patchMagmaWms({ layerName: cleaned, enabled: true });
  }

  function renderBasemapRow(item: (typeof BASEMAPS)[number]) {
    const active = layers.basemap === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-pressed={active}
        onClick={() => onChange({ basemap: item.id as BasemapId })}
        className={`flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] ${
          active ? "bg-select-soft text-fg" : "hover:bg-subtle text-fg"
        }`}
      >
        <span
          aria-hidden
          style={{ background: item.previewStyle }}
          className={`size-9 shrink-0 rounded-[9px] shadow-[var(--shadow-hairline)] ${
            active ? "ring-2 ring-[var(--select)]" : ""
          }`}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{item.name}</span>
          <span className="block truncate text-[11px] text-fg-muted">{item.subtitle}</span>
        </span>
        <kbd
          className={`grid size-6 shrink-0 place-items-center rounded-[6px] font-mono text-[11px] font-medium ${
            active
              ? "bg-[var(--select)] text-[var(--inverse-fg)]"
              : "bg-subtle text-fg-muted shadow-[var(--shadow-hairline)]"
          }`}
        >
          {item.shortcut}
        </kbd>
      </button>
    );
  }

  const legendUrl = `/api/magma/wms?request=GetLegendGraphic&layer=${encodeURIComponent(
    layers.magmaWms.layerName
  )}`;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[1500] bg-black/30 backdrop-blur-[2px] sm:hidden"
      />
      <div
        role="dialog"
        aria-label="Pengaturan layer peta dan shading terrain"
        className="fixed inset-x-2 bottom-2 z-[1600] flex max-h-[78dvh] flex-col overflow-hidden rounded-[22px] bg-surface shadow-[var(--shadow-overlay)] sm:absolute sm:inset-auto sm:right-3 sm:top-16 sm:z-[600] sm:max-h-[calc(100%-84px)] sm:w-[340px] sm:rounded-[18px]"
      >
        <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[var(--track-strong)]" />
        </div>
        <div className="flex items-center justify-between border-b border-[var(--border-soft)] px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-fg">Layer Peta</h3>
            <p className="max-w-[calc(100vw-5rem)] text-[11px] leading-4 text-fg-muted sm:max-w-none">Peta dasar, terrain, geologi MAGMA & overlay</p>
          </div>
          <Button variant="ghost" size="xs" aria-label="Tutup panel layer" onClick={onClose}>
            <X size={16} />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
          {/* 1. Basemap selector (CalTopo-style with visual swatches & shortcut keys) */}
          <section aria-label="Peta dasar utama" className="space-y-1">
            <p className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
              Peta Dasar
            </p>
            <div className="space-y-1">{primaryMaps.map(renderBasemapRow)}</div>
            <p className="px-1.5 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
              Peta Tambahan
            </p>
            <div className="space-y-1">{extraMaps.map(renderBasemapRow)}</div>
          </section>

          {/* 2. Terrain Shading customization (Real-time DEM Canvas shader) */}
          <section
            aria-label="Kustomisasi shading terrain"
            className="space-y-3 rounded-[14px] bg-subtle p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mountain size={16} strokeWidth={1.6} className="text-fg" />
                <span className="text-xs font-semibold text-fg">Shading Terrain (DEM)</span>
              </div>
              <Switch
                size="sm"
                checked={layers.terrain.enabled}
                onCheckedChange={(enabled) => patchTerrain({ enabled })}
                aria-label="Aktifkan shading terrain"
              />
            </div>

            {layers.terrain.enabled ? (
              <div className="space-y-3 pt-1">
                <Tabs
                  label="Mode shading terrain"
                  variant="pill"
                  size="sm"
                  layout="stretch"
                  value={layers.terrain.mode}
                  onValueChange={(v) => patchTerrain({ mode: v as TerrainMode })}
                  items={[
                    { value: "hillshade", label: "Hillshade" },
                    { value: "slope", label: "Lereng" },
                    { value: "elevation", label: "Elevasi" },
                  ]}
                />

                <label className="block text-xs text-fg">
                  <span className="flex justify-between">
                    <span>Opasitas shading</span>
                    <span className="font-mono tabular-nums text-fg-muted">
                      {layers.terrain.opacity}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={90}
                    step={5}
                    value={layers.terrain.opacity}
                    onChange={(e) => patchTerrain({ opacity: Number(e.target.value) })}
                    className="mt-1.5 w-full"
                  />
                </label>

                {layers.terrain.mode !== "slope" ? (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-xs text-fg">
                        <span className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1">
                            <Sun size={13} /> Arah cahaya (Azimuth)
                          </span>
                          <span className="font-mono tabular-nums text-fg-muted">
                            {layers.terrain.azimuth}°
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={5}
                          value={layers.terrain.azimuth}
                          onChange={(e) => patchTerrain({ azimuth: Number(e.target.value) })}
                          className="mt-1.5 w-full"
                        />
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {COMPASS_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            onClick={() => patchTerrain({ azimuth: p.value })}
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                              layers.terrain.azimuth === p.value
                                ? "bg-[var(--select)] text-[var(--inverse-fg)]"
                                : "bg-surface text-fg-muted hover:text-fg"
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block text-xs text-fg">
                      <span className="flex justify-between">
                        <span>Sudut matahari (Altitude)</span>
                        <span className="font-mono tabular-nums text-fg-muted">
                          {layers.terrain.altitude}°
                        </span>
                      </span>
                      <input
                        type="range"
                        min={15}
                        max={75}
                        step={3}
                        value={layers.terrain.altitude}
                        onChange={(e) => patchTerrain({ altitude: Number(e.target.value) })}
                        className="mt-1.5 w-full"
                      />
                    </label>

                    <label className="block text-xs text-fg">
                      <span className="flex justify-between">
                        <span>Intensitas relief (Z-Factor)</span>
                        <span className="font-mono tabular-nums text-fg-muted">
                          {layers.terrain.exaggeration.toFixed(1)}×
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0.5}
                        max={4}
                        step={0.1}
                        value={layers.terrain.exaggeration}
                        onChange={(e) => patchTerrain({ exaggeration: Number(e.target.value) })}
                        className="mt-1.5 w-full"
                      />
                    </label>
                  </>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs text-fg">
                      <span className="flex justify-between">
                        <span>Ambang kemiringan minimum</span>
                        <span className="font-mono tabular-nums text-fg-muted">
                          ≥ {layers.terrain.minSlopeDeg}°
                        </span>
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={35}
                        step={1}
                        value={layers.terrain.minSlopeDeg}
                        onChange={(e) => patchTerrain({ minSlopeDeg: Number(e.target.value) })}
                        className="mt-1.5 w-full"
                      />
                    </label>
                    <div className="flex flex-wrap gap-1.5 text-[11px] text-fg-muted">
                      <span>15–25° Agak curam</span>
                      <span>· 25–35° Curam</span>
                      <span>· 35–45° Sangat curam</span>
                      <span>· &gt;45° Terjal</span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-fg-muted">DEM: AWS Terrarium / SRTM</span>
                  <Button
                    variant="ghost"
                    size="xs"
                    leadingIcon={<RotateCcw size={12} />}
                    onClick={() => patchTerrain({ ...DEFAULT_TERRAIN, enabled: true })}
                  >
                    Reset
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-[11px] leading-4 text-fg-muted">
                Aktifkan untuk menambahkan relief hillshade, kemiringan lereng, atau pita elevasi di atas peta dasar.
              </p>
            )}
          </section>

          {/* 3. Feature 3: MAGMA Official Geology WMS Layer (CalTopo-style overlay with opacity & legend) */}
          <section
            aria-label="Layer Geologi WMS MAGMA"
            className="space-y-3 rounded-[14px] bg-subtle p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers size={16} strokeWidth={1.6} className="text-fg" />
                <span className="text-xs font-semibold text-fg">Layer Geologi MAGMA (WMS)</span>
              </div>
              <Switch
                size="sm"
                checked={layers.magmaWms.enabled}
                onCheckedChange={(enabled) => patchMagmaWms({ enabled })}
                aria-label="Aktifkan layer WMS geologi MAGMA"
              />
            </div>

            {layers.magmaWms.enabled ? (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-1">
                  {MAGMA_WMS_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setWmsDraftLayer(preset.id);
                        setLegendFailed(false);
                        patchMagmaWms({ layerName: preset.id });
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        layers.magmaWms.layerName === preset.id
                          ? "bg-[var(--select)] text-[var(--inverse-fg)]"
                          : "bg-surface text-fg-muted hover:text-fg"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-end gap-1.5">
                  <div className="min-w-0 flex-1">
                    <Input
                      size="sm"
                      label="Nama layer WMS (workspace:layer)"
                      value={wmsDraftLayer}
                      onValueChange={setWmsDraftLayer}
                      placeholder={DEFAULT_MAGMA_WMS.layerName}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={
                      !/^[A-Za-z0-9_-]+:[A-Za-z0-9_.-]+$/.test(wmsDraftLayer.trim()) ||
                      wmsDraftLayer.trim() === layers.magmaWms.layerName
                    }
                    onClick={applyCustomWmsLayer}
                  >
                    Terapkan
                  </Button>
                </div>

                {wmsWorkspaces && wmsWorkspaces.length > 0 && (
                  <p className="text-[11px] text-fg-muted">
                    Workspace diizinkan server PVMBG:{" "}
                    <span className="font-mono text-fg">{wmsWorkspaces.join(", ")}</span>
                  </p>
                )}

                <label className="block text-xs text-fg">
                  <span className="flex justify-between">
                    <span>Opasitas layer geologi</span>
                    <span className="font-mono tabular-nums text-fg-muted">
                      {layers.magmaWms.opacity}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={20}
                    max={95}
                    step={5}
                    value={layers.magmaWms.opacity}
                    onChange={(e) => patchMagmaWms({ opacity: Number(e.target.value) })}
                    className="mt-1.5 w-full"
                  />
                </label>

                {wmsError && (
                  <p role="status" className="rounded-[10px] bg-warning-soft p-2 text-[11px] leading-4 text-warning-text">
                    {wmsError}
                  </p>
                )}

                <div className="space-y-1.5 rounded-[10px] bg-surface p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-fg">Legenda resmi GeoServer</span>
                    <Badge tone="neutral" size="sm">
                      WMS 1.1.1
                    </Badge>
                  </div>
                  {!legendFailed ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={legendUrl}
                      alt={`Legenda WMS ${layers.magmaWms.layerName}`}
                      onError={() => setLegendFailed(true)}
                      className="max-h-36 rounded bg-surface p-1.5 object-contain"
                    />
                  ) : (
                    <p className="leading-4 text-fg-muted">
                      Grafik legenda belum tersedia untuk <code className="font-mono">{layers.magmaWms.layerName}</code> (nama layer penuh diberikan PVMBG melalui kanal institusi resmi).
                    </p>
                  )}
                  <p className="leading-4 text-fg-muted">
                    Sumber: <strong className="text-fg">{SOURCE}</strong>. Visualisasi terpisah dari perhitungan konektivitas LokaAkses. {DISCLAIMER}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11px] leading-4 text-fg-muted">
                Tumpuk peta zonasi geologi resmi GeoServer PVMBG (mis. <code className="font-mono">Jabar_Zonasi</code>) bersama ruas kritis & fasilitas vital.
              </p>
            )}
          </section>

          {/* 4. LokaAkses thematic overlays */}
          <section aria-label="Overlay LokaAkses" className="space-y-2">
            <p className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">
              Overlay Akses & Data Resmi
            </p>
            <div className="rounded-[12px] bg-subtle px-3 py-2.5">
              <Switch
                size="sm"
                side="left"
                checked={layers.impactedOnly}
                onCheckedChange={(impactedOnly) => onChange({ impactedOnly })}
                label="Fokus terdampak saja"
                description="Hanya tampilkan wilayah, RS/fasilitas, dan ruas yang terdampak."
              />
            </div>
            <div className="space-y-1">
              {(
                [
                  ["roads", "Ruas jalan terdampak / jaringan", false, null],
                  ["villages", "Desa / area terdampak", false, null],
                  ["facilities", "RS & fasilitas vital", false, null],
                  ["boundaries", "Batas administrasi", !hasBoundaries, !hasBoundaries ? "Belum tersedia" : null],
                  [
                    "hazards",
                    "Titik & zona snapshot MAGMA",
                    !hasHazards,
                    !hasHazards ? "Tidak aktif" : hazardStale ? "Tidak terkini" : "Aktif",
                  ],
                ] as const
              ).map(([key, label, disabled, badge]) => (
                <label
                  key={key}
                  className={`flex min-h-9 items-center justify-between gap-2 rounded-[10px] px-2 text-sm ${
                    disabled ? "opacity-55" : "hover:bg-subtle cursor-pointer"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      disabled={disabled}
                      onChange={(e) => onChange({ [key]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </span>
                  {badge && (
                    <Badge
                      tone={badge === "Aktif" ? "success" : badge === "Tidak terkini" ? "warning" : "neutral"}
                      size="sm"
                    >
                      {badge}
                    </Badge>
                  )}
                </label>
              ))}
            </div>

            <label className="mt-2 block px-2 text-xs text-fg">
              <span className="flex justify-between">
                <span>Opasitas ruas & zona</span>
                <span className="font-mono tabular-nums text-fg-muted">{layers.opacity}%</span>
              </span>
              <input
                className="mt-1.5 w-full"
                type="range"
                min={20}
                max={100}
                value={layers.opacity}
                onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              />
            </label>
            <p className="px-2 pt-2 text-[11px] leading-4 text-fg-muted">
              Pintasan peta dasar: <kbd className="font-mono">T</kbd> Topografi · <kbd className="font-mono">H</kbd> Hybrid ·{" "}
              <kbd className="font-mono">I</kbd> Satelit · <kbd className="font-mono">R</kbd> Ringkas ·{" "}
              <kbd className="font-mono">D</kbd> Gelap · <kbd className="font-mono">O</kbd> OSM. Layer hanya mengubah tampilan, bukan perhitungan konektivitas.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
