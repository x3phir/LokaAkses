export type Role = "admin" | "responder";
export type Mode = "confirmed" | "estimated";
export type AccessStatus = "ISOLATED" | "DETOUR" | "NORMAL" | "UNKNOWN";
export type ReportStatus = "PENDING" | "VERIFIED" | "REJECTED" | "RESOLVED";
export type FacilityType = "HOSPITAL" | "PUSKESMAS" | "POSKO";
export type Point = { latitude: number; longitude: number };
export type Profile = { id: string; display_name: string; role: Role; is_active: boolean; must_change_password: boolean };
export type Region = { id: number; name: string; code: string; boundary: GeoJSON.Geometry | null };
export type RoadNode = Point & { id: number };
export type RoadEdge = { id: number; region_id: number; source_node: number; target_node: number; length_m: number; name: string | null; highway_type: string; geometry: GeoJSON.LineString };
export type Village = Point & { id: number; region_id: number; name: string; population_est: number | null; nearest_node_id: number | null };
export type Facility = Point & { id: number; region_id: number; name: string; type: FacilityType; is_active: boolean; nearest_node_id: number | null; snap_distance_m: number | null };
export type Snapshot = { id: number; endpoint_key: string; payload_json: unknown; source_updated_at: string | null; fetched_at: string; expires_at: string };
export type Hazard = { id: number; label: string | null; zone_kind: string; geometry: GeoJSON.Geometry; fetched_at: string; expires_at: string };
export type LandslideRoadImpact = {
  event_id: string;
  event_title: string;
  source_latitude: number;
  source_longitude: number;
  edge_id: number;
  edge_name: string | null;
  latitude: number;
  longitude: number;
  distance_m: number;
  source_elevation_m: number | null;
  road_elevation_m: number | null;
  delta_z_m: number | null;
  slope_deg: number | null;
  aspect_alignment: number | null;
  vegetation_risk: number;
  vegetation_source: "raster" | "corridor_estimate";
  magma_susceptibility: "TINGGI" | "MENENGAH" | "RENDAH";
  score: number;
  mechanism: "DOWNSLOPE_RUNOUT" | "ROADBED_UNDERCUT";
  dem_available: boolean;
};
export type GraphData = { regions: Region[]; nodes: RoadNode[]; edges: RoadEdge[]; villages: Village[]; facilities: Facility[]; confirmed_edges: number[]; hazard_edges: number[]; hazards: Hazard[]; snapshots: Snapshot[]; impact_points?: LandslideRoadImpact[]; loaded_at: string };
export type ReportType = "ROAD_BLOCKED" | "BRIDGE_COLLAPSED" | "PASSABLE" | "UNABLE_TO_CHECK";
export type InspectionOutcome = "PASSABLE" | "BLOCKED" | "UNABLE_TO_CHECK";
export type InspectionStatus = "OPEN" | "COMPLETED" | "CANCELLED";
export type InspectionRequest = Point & {
  id: string;
  region_id: number;
  edge_id: number;
  edge_name: string | null;
  source_kind: "CRITICAL_EDGE" | "MAGMA_REPORT" | "MANUAL";
  source_ref: string | null;
  magma_unsur: string | null;
  affected_villages: number;
  affected_population: number;
  reason: string;
  status: InspectionStatus;
  requested_by: string;
  requested_by_name: string;
  created_at: string;
  completed_at: string | null;
  completed_by: string | null;
  completed_by_name: string | null;
  outcome: InspectionOutcome | null;
  outcome_note: string | null;
  linked_report_id: string | null;
};
export type RoadReport = Point & { id: string; client_uuid: string; region_id: number; reporter_id: string; report_type: ReportType; status: ReportStatus; description: string; photo_path: string | null; edge_id: number | null; captured_at: string; created_at: string; review_note: string | null; inspection_id?: string | null; inspection_outcome?: InspectionOutcome | null };
export const REPORT_TYPE_LABEL: Record<ReportType, string> = {
  ROAD_BLOCKED: "Akses terputus (jalan tertutup)",
  BRIDGE_COLLAPSED: "Akses terputus (jembatan rusak/ambles)",
  PASSABLE: "Roda empat bisa lewat",
  UNABLE_TO_CHECK: "Belum bisa diperiksa",
};
export const INSPECTION_OUTCOME_LABEL: Record<InspectionOutcome, string> = {
  PASSABLE: "Roda empat bisa lewat",
  BLOCKED: "Akses terputus",
  UNABLE_TO_CHECK: "Belum bisa diperiksa",
};
export const INSPECTION_STATUS_LABEL: Record<InspectionStatus, string> = {
  OPEN: "Menunggu pemeriksaan",
  COMPLETED: "Sudah diperiksa",
  CANCELLED: "Dibatalkan",
};
export const STATUS_LABEL: Record<AccessStatus | ReportStatus, string> = { ISOLATED: "Terisolasi total", DETOUR: "Akses terbatas", NORMAL: "Akses normal", UNKNOWN: "Tidak terhitung", PENDING: "Menunggu verifikasi", VERIFIED: "Terverifikasi", REJECTED: "Ditolak", RESOLVED: "Sudah dibuka kembali" };
export const FACILITY_LABEL: Record<FacilityType, string> = { HOSPITAL: "RSUD", PUSKESMAS: "Puskesmas", POSKO: "Posko" };
export const DISCLAIMER = "Aplikasi ini bukan kanal peringatan resmi PVMBG.";
export const SOURCE = "MAGMA Indonesia, PVMBG";
export const number = (value: number) => Math.round(value).toLocaleString("id-ID");
export const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value)) + " WIB" : "Belum tersedia";
export function freshness(snapshot: Pick<Snapshot, "fetched_at" | "expires_at">, now = Date.now()) {
  const age = now - Date.parse(snapshot.fetched_at);
  return { stale: age > 30 * 60_000, expired: age > 6 * 3_600_000 || now > Date.parse(snapshot.expires_at) };
}
