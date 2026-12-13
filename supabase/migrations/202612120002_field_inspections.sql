-- Migration 02: Extend report types for field inspections (PASSABLE / UNABLE_TO_CHECK)
-- and add optional field_inspections table for SQL analytics alongside server storage.
alter type public.report_type add value if not exists 'PASSABLE';
alter type public.report_type add value if not exists 'UNABLE_TO_CHECK';

create table if not exists public.field_inspections (
  id uuid primary key default gen_random_uuid(),
  region_id bigint not null references public.regions,
  edge_id bigint not null references public.road_edges,
  edge_name text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  source_kind text not null default 'CRITICAL_EDGE' check (source_kind in ('CRITICAL_EDGE','MAGMA_REPORT','MANUAL')),
  source_ref text,
  magma_unsur text,
  affected_villages integer not null default 0,
  affected_population integer not null default 0,
  reason text not null check (length(reason) between 6 and 500),
  status text not null default 'OPEN' check (status in ('OPEN','COMPLETED','CANCELLED')),
  requested_by uuid not null references public.profiles,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  completed_by uuid references public.profiles,
  outcome text check (outcome in ('PASSABLE','BLOCKED','UNABLE_TO_CHECK')),
  outcome_note text check (length(outcome_note) <= 500),
  linked_report_id uuid references public.road_reports
);

alter table public.field_inspections enable row level security;
revoke all on public.field_inspections from anon, authenticated;
grant select on public.field_inspections to authenticated;
create policy inspections_read on public.field_inspections
  for select to authenticated
  using (public.active_member());
