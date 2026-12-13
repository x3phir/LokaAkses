/**
 * MAGMA Indonesia Open API v2 — Type definitions & safe parsers
 * Aligned with official PVMBG Postman documentation (MAGMA - OPEN API v2).
 */

export type MagmaVolcanoStatusGroup = {
  level: number;
  status: string;
  jumlah: number;
  daftar_gunungapi: (string | { name: string; date?: string })[];
};

export type MagmaVolcanoVarItem = {
  gunung_api: {
    code: string;
    nama: string;
    deskripsi: string;
    status: number;
    koordinat: { latitude: number; longitude: number };
    elevation: number;
  };
  laporan_terakhir: {
    noticenumber: string;
    tanggal: string;
    dibuat_oleh: string;
    visual?: { deskripsi?: string | null; lainnya?: string | null; foto?: string | null } | null;
    klimatologi?: { deskripsi?: string | null } | null;
    gempa?: { deskripsi?: string[] | null; grafik?: string | null } | null;
    rekomendasi?: string | null;
  };
  url?: string;
  share?: { url?: string; description?: string; photo?: string | null };
};

export type MagmaVolcanoSnapshotPayload = {
  _simulation?: boolean;
  source_endpoints?: string[];
  status_summary?: {
    url?: string;
    latest: MagmaVolcanoStatusGroup[];
  };
  data: MagmaVolcanoVarItem[];
  meta?: { total: number; current_page: number; per_page: number };
};

export type MagmaGroundMovementItem = {
  id: string;
  judul: string;
  pelapor: string | null;
  local_datetime: string;
  updated_at: string | null;
  time_zone: string;
  iso_datetime: string | null;
  latitude: number;
  longitude: number;
  provinsi: string | null;
  kabupaten_kota: string | null;
  kecamatan: string | null;
  kelurahan: string | null;
  deskripsi: string | null;
  kerentanan: string | null;
  rekomendasi: string | null;
  url?: string;
  thumbnail?: string | null;
  share?: { url?: string; description?: string };
};

export type MagmaGroundMovementSnapshotPayload = {
  _simulation?: boolean;
  source_endpoints?: string[];
  data: MagmaGroundMovementItem[];
  links?: Record<string, string | null>;
  meta?: { total: number; current_page: number; last_page: number; per_page: number };
};

export type MagmaEarthquakeItem = {
  id: string;
  judul: string;
  deskripsi: string | null;
  rekomendasi: string | null;
  date: string | null;
  local_datetime: string;
  time_zone: string;
  magnitude: number;
  kedalaman: number;
  latitude: number;
  longitude: number;
  lokasi: string | null;
  kota_terdekat: string | null;
  zone: string | null;
  intensitas: string | null;
  berpotensi_tsunami: boolean;
  url?: string;
  thumbnail?: string | null;
  share?: { url?: string; description?: string };
};

export type MagmaEarthquakeSnapshotPayload = {
  _simulation?: boolean;
  source_endpoints?: string[];
  data: MagmaEarthquakeItem[];
  links?: Record<string, string | null>;
  meta?: { total: number; current_page: number; last_page: number; per_page: number };
};

export const VOLCANO_LEVEL_LABEL: Record<number, string> = {
  1: "Level I (Normal)",
  2: "Level II (Waspada)",
  3: "Level III (Siaga)",
  4: "Level IV (Awas)",
};

export type MagmaLocationVolcanoZone = {
  id?: number;
  namobj: string;
  indga: number;
  remark: string | null;
};

export type MagmaLocationGroundMovementZone = {
  id?: number;
  unsur: string;
  keterangan: string | null;
  wilayah: string | null;
  zona: string | null;
};

export type MagmaLocationEarthquakeZone = {
  krbid: string | null;
  kelas: string;
  namobj: string | null;
};

export type MagmaLocationTsunamiZone = {
  unsur: string;
  wilayah: string | null;
  tahun: string | number | null;
};

export type MagmaLocationAwarenessData = {
  provinsi: string | null;
  kab_kota: string | null;
  volcano: MagmaLocationVolcanoZone | null;
  volcano_advisory: MagmaLocationVolcanoZone | null;
  ground_movement: MagmaLocationGroundMovementZone | null;
  earthquake: MagmaLocationEarthquakeZone | null;
  tsunami: MagmaLocationTsunamiZone | null;
};

export type MagmaLocationAwarenessResponse = {
  lat: number;
  lng: number;
  fetched_at: string;
  /** The public location endpoint does not currently expose a publication timestamp. */
  source_updated_at: string | null;
  cached: boolean;
  stale: boolean;
  source: string;
  source_endpoint: string;
  data: MagmaLocationAwarenessData;
};

/**
 * Determine whether a MAGMA Ground Movement report describes an actual event
 * with usable coordinates (vs. relocation site surveys or missing coordinates).
 */
export function classifyGroundMovementReport(item: Pick<MagmaGroundMovementItem, "judul" | "deskripsi" | "latitude" | "longitude">): {
  canInspectNearby: boolean;
  hasCoords: boolean;
  isSurveyOnly: boolean;
  reason: string;
} {
  const hasCoords =
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude) &&
    Math.abs(item.latitude) > 0.0001 &&
    Math.abs(item.longitude) > 0.0001 &&
    Math.abs(item.latitude) <= 90 &&
    Math.abs(item.longitude) <= 180;

  const text = `${item.judul} ${(item.deskripsi ?? "").slice(0, 260)}`.toLocaleLowerCase("id-ID");
  const isSurveyOnly =
    /(lahan\s+relokasi|calon\s+lahan|hunian\s+tetap|huntap|kelayakan\s+lahan|rencana\s+relokasi)/i.test(text);

  if (!hasCoords) {
    return {
      canInspectNearby: false,
      hasCoords: false,
      isSurveyOnly,
      reason: "Koordinat titik tidak tercantum pada rekaman laporan resmi.",
    };
  }
  if (isSurveyOnly) {
    return {
      canInspectNearby: false,
      hasCoords: true,
      isSurveyOnly: true,
      reason: "Rekaman membahas kajian calon lahan relokasi/hunian, bukan titik kejadian gangguan jalan.",
    };
  }
  return {
    canInspectNearby: true,
    hasCoords: true,
    isSurveyOnly: false,
    reason: "Memiliki koordinat kejadian untuk menelusuri ruas sekitar yang layak diperiksa.",
  };
}

/** Strip simple HTML tags from MAGMA rich-text fields for safe plain-text rendering (never dangerouslySetInnerHTML). */
export function stripHtml(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&deg;/gi, "°")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
