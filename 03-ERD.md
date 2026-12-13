# ERD — LokaAkses (nama kerja)

| | |
|---|---|
| Versi | 0.1 (draft) |
| Tanggal | 10 Desember 2026 |
| Basis data | PostgreSQL 16 + PostGIS; SRID 4326 untuk semua kolom geometri |
| Merujuk | PRD (status kanonik §5), TRD (parameter §4, API §8) |

**Peran dokumen ini.** ERD adalah pemilik tunggal untuk **data yang disimpan**: tabel, kolom, tipe enum persisten, kunci, constraint, indeks, retensi.
Arti bisnis status ada di PRD §5; algoritma yang menurunkannya ada di TRD §7; nilai parameter (mis. retensi) ada di TRD §4. Data **turunan yang tidak disimpan** tercantum di §6.

---

## 1. Diagram

```mermaid
erDiagram
  study_areas ||--|{ regions : mencakup
  regions ||--o{ road_nodes : memiliki
  regions ||--o{ road_edges : memiliki
  regions ||--o{ villages : memiliki
  regions ||--o{ vital_facilities : memiliki
  regions ||--o{ road_reports : memiliki
  road_nodes ||--o{ road_edges : source_node
  road_nodes ||--o{ road_edges : target_node
  road_nodes ||--o{ villages : nearest_node_id
  road_nodes ||--o{ vital_facilities : nearest_node_id
  road_edges ||--o{ road_reports : edge_id
  users ||--o{ road_reports : reporter_id
  users ||--o{ road_reports : reviewed_by
  users ||--o{ road_reports : resolved_by
  users ||--o{ vital_facilities : updated_by
  users ||--o{ audit_logs : actor_id
  users ||--o{ users : created_by
  magma_snapshots ||--o{ hazard_zones : snapshot_id

  users {
    uuid id PK
    citext email UK
    text password_hash
    user_role role
    text display_name
    boolean is_active
    boolean must_change_password
    uuid created_by FK
    timestamptz created_at
    timestamptz last_login_at
  }
  regions {
    int id PK
    int study_area_id FK
    text code UK
    text name
    geometry bbox_geom
    date osm_extract_date
    timestamptz created_at
  }
  study_areas {
    int id PK
    text code UK
    text name
    geometry bbox_geom
    int graph_version
    timestamptz created_at
  }
  road_nodes {
    bigint id PK
    int region_id FK
    bigint osm_node_id
    geometry geom
  }
  road_edges {
    bigint id PK
    int region_id FK
    bigint source_node FK
    bigint target_node FK
    real length_m
    highway_class highway_type
    bigint osm_way_id
    text name
    geometry geom
  }
  villages {
    bigint id PK
    int region_id FK
    text name
    text admin_code
    int population_est
    bigint nearest_node_id FK
    real snap_distance_m
    access_vulnerability access_vulnerability
    bigint_array critical_edge_ids
    timestamptz vulnerability_computed_at
    geometry geom
  }
  vital_facilities {
    bigint id PK
    int region_id FK
    text name
    facility_type type
    bigint nearest_node_id FK
    real snap_distance_m
    boolean is_active
    uuid updated_by FK
    timestamptz updated_at
    geometry geom
  }
  road_reports {
    uuid id PK
    uuid client_uuid UK
    int region_id FK
    uuid reporter_id FK
    report_type report_type
    report_status status
    text description
    text photo_path
    geometry geom
    bigint edge_id FK
    real snap_distance_m
    timestamptz captured_at
    timestamptz created_at
    uuid reviewed_by FK
    timestamptz reviewed_at
    text review_note
    uuid resolved_by FK
    timestamptz resolved_at
  }
  magma_snapshots {
    bigint id PK
    text endpoint_key
    jsonb payload_json
    text payload_hash
    timestamptz source_updated_at
    timestamptz fetched_at
    timestamptz expires_at
  }
  hazard_zones {
    bigint id PK
    bigint snapshot_id FK
    hazard_type hazard_type
    zone_kind zone_kind
    text source_ref
    text label
    text official_level_raw
    boolean is_active
    geometry geom
    timestamptz created_at
  }
  audit_logs {
    bigint id PK
    uuid actor_id FK
    text action
    text entity_type
    text entity_id
    jsonb detail_json
    timestamptz created_at
  }
```

Sebelas tabel: `users`, `study_areas`, `regions`, `road_nodes`, `road_edges`, `villages`, `vital_facilities`, `road_reports`, `magma_snapshots`, `hazard_zones`, `audit_logs`. `study_areas` adalah unit perhitungan graf gabungan; `regions` adalah unit administratif untuk pemilihan/filter data. Sesi pengguna **tidak** disimpan di basis data (ada di Valkey, TRD §9).

## 2. Kamus Data

Tipe kunci: `uuid` untuk entitas yang diinput pengguna (`users`, `road_reports`); `integer`/`bigint` identity untuk data spasial dan graf.

### 2.1 `users`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | uuid | tidak | PK |
| `email` | citext | tidak | Unik |
| `password_hash` | text | tidak | `argon2id` |
| `role` | `user_role` | tidak | |
| `display_name` | text | tidak | |
| `is_active` | boolean | tidak | Default `true` |
| `must_change_password` | boolean | tidak | Default `true` untuk akun yang dibuat Koordinator |
| `created_by` | uuid | ya | FK `users.id` |
| `created_at`, `last_login_at` | timestamptz | tidak / ya | |

### 2.2 `regions`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | integer | tidak | PK, identity |
| `study_area_id` | integer | tidak | FK `study_areas.id`; graf dapat melintasi batas semua `regions` dalam area yang sama |
| `code` | text | tidak | Slug unik, mis. kode kabupaten |
| `name` | text | tidak | Nama administratif resmi |
| `bbox_geom` | geometry(Polygon) | tidak | Batas administratif resmi |
| `osm_extract_date` | date | ya | Tanggal ekstrak OSM |
| `created_at` | timestamptz | tidak | |

### 2.11 `study_areas`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | integer | tidak | PK, identity |
| `code` | text | tidak | Slug unik; MVP tetap `bandung-raya` untuk kompatibilitas API, dengan nama area "Kawasan Cisarua & Sekitarnya (5 Kecamatan)" |
| `name` | text | tidak | Nama kawasan perhitungan |
| `bbox_geom` | geometry(MultiPolygon) | tidak | Gabungan batas administratif anggota |
| `graph_version` | integer | tidak | Bertambah saat graf gabungan di-ingest ulang |
| `created_at` | timestamptz | tidak | |

### 2.3 `road_nodes`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `region_id` | integer | tidak | FK `regions.id` |
| `osm_node_id` | bigint | ya | Asal simpul OSM bila ada |
| `geom` | geometry(Point) | tidak | |

### 2.4 `road_edges`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `region_id` | integer | tidak | FK |
| `source_node`, `target_node` | bigint | tidak | FK `road_nodes.id`; graf diperlakukan tak berarah (TRD ADR-08) |
| `length_m` | real | tidak | > 0 |
| `highway_type` | `highway_class` | tidak | |
| `osm_way_id` | bigint | ya | |
| `name` | text | ya | |
| `geom` | geometry(LineString) | tidak | |

### 2.5 `villages`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `region_id` | integer | tidak | FK |
| `name` | text | tidak | |
| `admin_code` | text | ya | Kode wilayah administrasi bila tersedia |
| `population_est` | integer | ya | ≥ 0; NULL jika sumber tidak ada (PRD OQ-03) |
| `nearest_node_id` | bigint | ya | FK `road_nodes.id`; NULL bila *snap* gagal |
| `snap_distance_m` | real | ya | Jarak ke simpul |
| `access_vulnerability` | `access_vulnerability` | ya | NULL bila `nearest_node_id` NULL atau belum dihitung |
| `critical_edge_ids` | bigint[] | tidak | Default `{}`; terisi bila `SINGLE_ACCESS` |
| `vulnerability_computed_at` | timestamptz | ya | |
| `geom` | geometry(Point) | tidak | |

### 2.6 `vital_facilities`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `region_id` | integer | tidak | FK |
| `name` | text | tidak | |
| `type` | `facility_type` | tidak | |
| `nearest_node_id` | bigint | ya | FK; NULL bila gagal *snap* (fasilitas tidak dipakai dalam perhitungan) |
| `snap_distance_m` | real | ya | |
| `is_active` | boolean | tidak | Default `true`; penghapusan = nonaktifkan |
| `updated_by` | uuid | ya | FK `users.id` |
| `updated_at` | timestamptz | tidak | |
| `geom` | geometry(Point) | tidak | |

### 2.7 `road_reports`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | uuid | tidak | PK |
| `client_uuid` | uuid | tidak | Dibuat klien; **unik** — kunci idempotensi laporan offline |
| `region_id` | integer | tidak | FK |
| `reporter_id` | uuid | tidak | FK `users.id` |
| `report_type` | `report_type` | tidak | |
| `status` | `report_status` | tidak | Default `PENDING` |
| `description` | text | ya | ≤ `REPORT_DESC_MAX_CHAR` (TRD §4) |
| `photo_path` | text | ya | Jalur relatif di `UPLOAD_DIR`; satu foto per laporan |
| `geom` | geometry(Point) | tidak | Lokasi dilaporkan |
| `edge_id` | bigint | ya | FK `road_edges.id`; hasil *snap* server atau pilihan Koordinator |
| `snap_distance_m` | real | ya | |
| `captured_at` | timestamptz | tidak | Waktu laporan dibuat di perangkat; tetap dicatat bila laporan tanpa foto |
| `created_at` | timestamptz | tidak | Waktu diterima server |
| `reviewed_by`, `reviewed_at` | uuid / timestamptz | ya | Diisi saat `VERIFIED` atau `REJECTED` |
| `review_note` | text | ya | Wajib saat `REJECTED` |
| `resolved_by`, `resolved_at` | uuid / timestamptz | ya | Diisi saat `RESOLVED` |

### 2.8 `magma_snapshots`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `endpoint_key` | text | tidak | Nilai: lihat TRD §5.1 |
| `payload_json` | jsonb | tidak | Respons MAGMA apa adanya |
| `payload_hash` | text | tidak | Deteksi perubahan |
| `source_updated_at` | timestamptz | ya | Waktu pembaruan menurut MAGMA |
| `fetched_at` | timestamptz | tidak | Waktu diambil |
| `expires_at` | timestamptz | tidak | Batas pemakaian cache |

### 2.9 `hazard_zones`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `snapshot_id` | bigint | tidak | FK `magma_snapshots.id` |
| `hazard_type` | `hazard_type` | tidak | |
| `zone_kind` | `zone_kind` | tidak | |
| `source_ref` | text | tidak | ID objek menurut MAGMA |
| `label` | text | ya | Nama objek (mis. nama gunung/lokasi) |
| `official_level_raw` | text | ya | Label/tingkat dari MAGMA **verbatim** (PRD BR-01) |
| `is_active` | boolean | tidak | `false` bila digantikan snapshot lebih baru |
| `geom` | geometry(Polygon) | tidak | |
| `created_at` | timestamptz | tidak | |

### 2.10 `audit_logs`
| Kolom | Tipe | Null | Keterangan |
|---|---|---|---|
| `id` | bigint | tidak | PK |
| `actor_id` | uuid | ya | FK `users.id`; NULL untuk aksi sistem |
| `action` | text | tidak | Mis. `report.approve`, `report.reject`, `report.resolve`, `facility.update`, `user.create`, `sitrep.export` |
| `entity_type`, `entity_id` | text | tidak | |
| `detail_json` | jsonb | ya | Tanpa kata sandi/rahasia |
| `created_at` | timestamptz | tidak | |

## 3. Tipe Enum Persisten

Arti setiap nilai: PRD §5. Nilai di bawah wajib identik dengan PRD dan TRD.

| Enum | Nilai |
|---|---|
| `user_role` | `responder`, `admin` |
| `highway_class` | `trunk`, `primary`, `secondary`, `tertiary`, `unclassified`, `residential` |
| `facility_type` | `HOSPITAL`, `PUSKESMAS`, `POSKO` |
| `report_type` | `ROAD_BLOCKED`, `BRIDGE_COLLAPSED` |
| `report_status` | `PENDING`, `VERIFIED`, `REJECTED`, `RESOLVED` |
| `hazard_type` | `VOLCANO_RADIUS`, `GROUND_MOVEMENT` |
| `zone_kind` | `OFFICIAL_AREA`, `CHECK_AREA` |
| `access_vulnerability` | `SINGLE_ACCESS`, `REDUNDANT` |

## 4. Constraint dan Indeks

**Constraint**
- `road_edges`: `length_m > 0`; `source_node <> target_node`.
- `villages`: `population_est >= 0` bila tidak NULL.
- `road_reports`: `char_length(description) <= REPORT_DESC_MAX_CHAR` (nilai dari TRD §4, dibangkitkan dari konfigurasi bersama saat migrasi; tidak ditulis literal di sini); `status = 'VERIFIED'` ⇒ `edge_id`, `reviewed_by`, `reviewed_at` tidak NULL; `status = 'REJECTED'` ⇒ `reviewed_by`, `review_note` tidak NULL; `status = 'RESOLVED'` ⇒ `resolved_by`, `resolved_at` tidak NULL.
- `hazard_zones`: `zone_kind = 'CHECK_AREA'` hanya untuk `hazard_type = 'GROUND_MOVEMENT'`.
- Semua FK `ON DELETE RESTRICT`, kecuali `hazard_zones.snapshot_id` `ON DELETE CASCADE` (mengikuti retensi snapshot).

**Indeks**
| Tabel | Indeks | Tujuan |
|---|---|---|
| semua tabel geometri | GiST pada `geom` | Irisan zona↔ruas, pencarian ruas terdekat |
| `road_edges` | btree `(region_id)`, `(source_node)`, `(target_node)` | Muat graf, adjacency |
| `regions` | btree `(study_area_id)` | Ambil anggota administratif pada satu graf gabungan |
| `villages` | btree `(region_id)`; trigram pada `name` | Pencarian FR-03 |
| `vital_facilities` | btree `(region_id, is_active)` | Muat fasilitas aktif |
| `road_reports` | btree `(region_id, status)`, `(reporter_id, created_at DESC)`, unik `(client_uuid)` | Antrean Koordinator, riwayat sendiri, idempotensi |
| `magma_snapshots` | btree `(endpoint_key, fetched_at DESC)` | Ambil snapshot terbaru |
| `hazard_zones` | btree `(is_active)` | Muat zona aktif |
| `audit_logs` | btree `(created_at DESC)`, `(actor_id)` | Penelusuran |

## 5. Retensi
| Data | Aturan |
|---|---|
| `magma_snapshots` (+ `hazard_zones` melalui cascade) | Dihapus setelah `SNAPSHOT_RETENTION_DAY` (TRD §4) |
| `road_reports`, `audit_logs` | Disimpan selama masa kompetisi dan evaluasi; kebijakan lanjutan ditentukan pemilik karya (PRD BR-10) |
| Foto | Mengikuti `road_reports.photo_path`; hapus berkas bersama laporan bila laporan dihapus |

## 6. Data Turunan yang Tidak Disimpan
| Data | Diturunkan oleh |
|---|---|
| Status ruas (`NORMAL`, `POTENTIALLY_IMPACTED`, `CONFIRMED_CUT`) | TRD §7.2 dari `road_reports` + `hazard_zones` |
| Status Konektivitas Desa (`ISOLATED`, `DETOUR`, `NORMAL`, `UNKNOWN`) | TRD §7.3 |
| Mode Tampilan (`confirmed`, `estimated`) | Parameter permintaan (PRD §5.1) |
| Hasil What-If, rute logistik | TRD §7.5, §7.7; hanya di cache |
| Indikator `stale` / `expired` | TRD §5.4 dari `fetched_at` |
| Sesi, token MAGMA, kunci penguncian sinkronisasi | Valkey (TRD §5.2, §9) |
