"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge, type BadgeTone } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { EmptyState } from "./uistacks/empty-state";
import { Pagination } from "./uistacks/pagination";
import { SkeletonLayout } from "./uistacks/skeleton";
import AnimatedList from "./ui/animated-list";
import { PageTitle, Panel } from "./common";
import { useResource } from "./use-resource";
import { dateTime } from "@/lib/domain";

type AuditRow = {
  id: number;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  detail_json: Record<string, unknown>;
  created_at: string;
};

type AuditResponse = {
  rows: AuditRow[];
  total: number | null;
  page: number;
};

function actionTone(action: string): BadgeTone {
  if (action.includes("verified") || action.includes("activate") || action.includes("resolved")) return "success";
  if (action.includes("rejected") || action.includes("deactivate")) return "danger";
  if (action.includes("reset") || action.includes("sitrep")) return "warning";
  return "neutral";
}

export function AuditView() {
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const res = useResource<AuditResponse>(`/api/audit?page=${page - 1}`);

  const rows = res.data?.rows ?? [];
  const total = res.data?.total ?? rows.length;
  const activeRow = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;

  return (
    <>
      <PageTitle
        title="Log aktivitas posko"
        description="Catatan audit untuk setiap verifikasi laporan, perubahan fasilitas vital, pengelolaan akun relawan, dan ekspor laporan situasi."
        action={
          <Button
            variant="secondary"
            size="lg"
            leadingIcon={<RefreshCw size={16} />}
            loading={res.loading}
            onClick={() => void res.reload()}
          >
            Muat ulang
          </Button>
        }
      />

      <Panel className="space-y-4">
        {res.loading && !res.data ? (
          <SkeletonLayout layout="table" rows={6} columns={4} label="Memuat log aktivitas" />
        ) : res.error ? (
          <EmptyState
            variant="error"
            title="Log aktivitas gagal dimuat"
            description={res.error}
            primaryAction={{ label: "Coba kembali", onClick: () => void res.reload(), loading: res.loading }}
          />
        ) : !rows.length ? (
          <EmptyState
            meta="Belum ada catatan"
            title="Belum ada log aktivitas"
            description="Setiap keputusan verifikasi, pengelolaan fasilitas, pengelolaan akun, dan ekspor SitRep akan tercatat di sini."
          />
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <AnimatedList
              items={rows.map((row) => ({
                id: row.id,
                title: row.action,
                description: `${row.entity_type} · ${row.entity_id.slice(0, 18)}`,
                meta: dateTime(row.created_at),
                badge: (
                  <Badge tone={actionTone(row.action)} size="sm">
                    {row.entity_type}
                  </Badge>
                ),
                data: row,
              }))}
              selectedIndex={rows.findIndex((r) => r.id === activeRow?.id)}
              onItemSelect={(item) => {
                if (item.data) setSelectedId(item.data.id);
              }}
              animation="pop"
              maxHeight={480}
              radius={14}
              gap={8}
              stagger={0.03}
              fadeSize={48}
              showGradients
              displayScrollbar
              selectOnHover={false}
              enableArrowNavigation
            />
            {activeRow && (
              <div className="space-y-3 rounded-[16px] bg-subtle p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={actionTone(activeRow.action)} size="sm">
                    {activeRow.action}
                  </Badge>
                  <span className="text-xs text-fg-muted tabular-nums">
                    {dateTime(activeRow.created_at)}
                  </span>
                </div>
                <dl className="detail-list bg-surface">
                  <div>
                    <dt>Entitas</dt>
                    <dd className="font-mono text-xs">{activeRow.entity_type}</dd>
                  </div>
                  <div>
                    <dt>ID Entitas</dt>
                    <dd className="truncate font-mono text-xs">{activeRow.entity_id}</dd>
                  </div>
                  <div>
                    <dt>Aktor</dt>
                    <dd className="truncate font-mono text-xs">
                      {activeRow.actor_id ? `${activeRow.actor_id.slice(0, 12)}…` : "Sistem"}
                    </dd>
                  </div>
                </dl>
                {Object.keys(activeRow.detail_json ?? {}).length > 0 && (
                  <pre className="max-h-52 overflow-auto rounded-[12px] bg-surface p-3 font-mono text-[11px] leading-5 text-fg-muted">
                    {JSON.stringify(activeRow.detail_json, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {total > 50 && (
          <div className="pt-2">
            <Pagination
              total={total}
              page={page}
              pageSize={50}
              pageSizes={[]}
              locale="id-ID"
              itemLabel="aktivitas"
              onPageChange={setPage}
            />
          </div>
        )}
      </Panel>
    </>
  );
}
