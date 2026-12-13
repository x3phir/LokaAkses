"use client";

import { useState, type FormEvent } from "react";
import { Hospital, MapPin, Pencil, Plus, Save } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { Input } from "./uistacks/input";
import { Switch } from "./uistacks/switch";
import { DataGate, PageTitle, Panel, Select } from "./common";
import { MapView } from "./map-view";
import AnimatedList from "./ui/animated-list";
import { useApp } from "./providers";
import { FACILITY_LABEL, number, type Facility, type FacilityType } from "@/lib/domain";
import { message, request } from "@/lib/client";

export function FacilitiesView() {
  const { data, refresh } = useApp();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [regionId, setRegionId] = useState("");
  const [type, setType] = useState<FacilityType>("HOSPITAL");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [filterRegion, setFilterRegion] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  const facilities = (data?.facilities ?? []).filter((f) => !filterRegion || String(f.region_id) === filterRegion);
  const point =
    lat !== "" && lng !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
      ? { latitude: Number(lat), longitude: Number(lng) }
      : null;

  function startNew() {
    setEditingId(null);
    setName("");
    setRegionId(data?.regions[0] ? String(data.regions[0].id) : "");
    setType("HOSPITAL");
    setLat("");
    setLng("");
    setIsActive(true);
    setFeedback(null);
  }

  function startEdit(f: Facility) {
    setEditingId(f.id);
    setName(f.name);
    setRegionId(String(f.region_id));
    setType(f.type);
    setLat(f.latitude.toFixed(6));
    setLng(f.longitude.toFixed(6));
    setIsActive(f.is_active);
    setFeedback(null);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await request<{ id: number }>("/api/facilities", {
        method: "POST",
        body: JSON.stringify({
          ...(editingId ? { id: editingId } : {}),
          name,
          region_id: Number(regionId),
          type,
          latitude: Number(lat),
          longitude: Number(lng),
          is_active: isActive,
        }),
      });
      setFeedback({
        kind: "success",
        text: editingId
          ? "Data fasilitas vital berhasil diperbarui dan disnap ulang ke jaringan jalan."
          : "Fasilitas vital baru berhasil ditambahkan dan disnap ke simpul jalan terdekat.",
      });
      startNew();
      await refresh();
    } catch (e) {
      setFeedback({ kind: "danger", text: message(e) });
    } finally {
      setBusy(false);
    }
  }

  const regionName = (id: number) => data?.regions.find((r) => r.id === id)?.name ?? `Wilayah #${id}`;

  return (
    <>
      <PageTitle
        title="Kelola fasilitas vital"
        description="Tambah atau perbarui titik RSUD, Puskesmas, dan Posko. Setiap penyimpanan otomatis menyambungkan fasilitas ke simpul jalan terdekat dalam radius 2 km."
        action={
          <Button variant="primary" size="lg" leadingIcon={<Plus size={16} />} onClick={startNew}>
            Fasilitas baru
          </Button>
        }
      />

      {feedback && (
        <div className="mb-5">
          <AlertBanner variant={feedback.kind} title={feedback.kind === "success" ? "Tersimpan" : "Gagal menyimpan"} dismissible onOpenChange={(o) => !o && setFeedback(null)}>
            {feedback.text}
          </AlertBanner>
        </div>
      )}

      <DataGate>
        <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <Panel className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-2">
                <Hospital size={18} strokeWidth={1.5} />
                <h2 className="text-base font-semibold">Daftar fasilitas ({number(facilities.length)})</h2>
              </div>
              <Select label="Filter wilayah" value={filterRegion} onChange={(e) => setFilterRegion(e.target.value)}>
                <option value="">Semua wilayah</option>
                {data?.regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </div>

            {!facilities.length ? (
              <EmptyState
                size="sm"
                title="Belum ada fasilitas vital"
                description="Tambahkan minimal satu RSUD, Puskesmas, atau Posko aktif agar status konektivitas desa dapat dihitung."
              />
            ) : (
              <AnimatedList
                items={facilities.map((f) => ({
                  id: f.id,
                  title: f.name,
                  description: `${regionName(f.region_id)} · ${FACILITY_LABEL[f.type]}`,
                  meta: f.is_active ? "Aktif" : "Nonaktif",
                  badge: <Badge tone={f.is_active ? "success" : "warning"} size="sm">{f.is_active ? "Aktif" : "Nonaktif"}</Badge>,
                  data: f,
                }))}
                onItemSelect={(item) => item.data && startEdit(item.data)}
                animation="pop" maxHeight={520} radius={14} gap={8} stagger={0.03}
                showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
                empty={<EmptyState size="sm" title="Belum ada fasilitas vital" description="Tambahkan minimal satu RSUD, Puskesmas, atau Posko aktif."/>}
              />
            )}
          </Panel>

          <Panel className="space-y-4">
            <h2 className="text-base font-semibold">{editingId ? `Ubah fasilitas #${editingId}` : "Tambah fasilitas vital"}</h2>
            <form onSubmit={save} className="space-y-4">
              <Input
                label="Nama fasilitas"
                placeholder="Contoh: RSUD Al Ihsan / Posko Lembang"
                required
                minLength={3}
                maxLength={150}
                value={name}
                onValueChange={setName}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select label="Wilayah administratif" required value={regionId} onChange={(e) => setRegionId(e.target.value)}>
                  <option value="" disabled>
                    Pilih wilayah
                  </option>
                  {data?.regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
                <Select label="Jenis fasilitas" value={type} onChange={(e) => setType(e.target.value as FacilityType)}>
                  <option value="HOSPITAL">RSUD</option>
                  <option value="PUSKESMAS">Puskesmas</option>
                  <option value="POSKO">Posko</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input label="Lintang" type="number" step="any" min="-90" max="90" required value={lat} onValueChange={setLat} />
                <Input label="Bujur" type="number" step="any" min="-180" max="180" required value={lng} onValueChange={setLng} />
              </div>

              <div className="rounded-[12px] bg-subtle px-3.5 py-2.5">
                <Switch
                  side="left"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  label="Fasilitas aktif"
                  description="Hanya fasilitas aktif yang dihitung sebagai tujuan akses desa."
                />
              </div>

              <div className="h-[260px]">
                <MapView
                  point={point}
                  onPick={(p) => {
                    setLat(p.latitude.toFixed(6));
                    setLng(p.longitude.toFixed(6));
                  }}
                />
              </div>
              <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                <MapPin size={14} /> Klik peta untuk menentukan koordinat fasilitas.
              </p>

              <div className="flex gap-2">
                <Button type="submit" size="lg" className="flex-1" loading={busy} leadingIcon={<Save size={16} />}>
                  {editingId ? "Simpan perubahan" : "Tambah fasilitas"}
                </Button>
                {editingId && (
                  <Button type="button" variant="secondary" size="lg" onClick={startNew}>
                    Batal
                  </Button>
                )}
              </div>
            </form>
          </Panel>
        </div>
      </DataGate>
    </>
  );
}
