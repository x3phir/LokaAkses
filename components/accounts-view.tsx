"use client";

import { useState, type FormEvent } from "react";
import { KeyRound, RefreshCw, UserCheck, UserPlus, UserX, Users } from "lucide-react";
import { AlertBanner } from "./uistacks/alert-banner";
import { Badge } from "./uistacks/badge";
import { Button } from "./uistacks/button";
import { CopyField } from "./uistacks/copy-field";
import { EmptyState } from "./uistacks/empty-state";
import { Input } from "./uistacks/input";
import { SkeletonLayout } from "./uistacks/skeleton";
import { PageTitle, Panel } from "./common";
import { useResource } from "./use-resource";
import { dateTime } from "@/lib/domain";
import { message, request } from "@/lib/client";
import AnimatedList from "./ui/animated-list";

type ResponderRow = {
  id: string;
  display_name: string;
  role: "responder";
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
};

export function AccountsView() {
  const res = useResource<ResponderRow[]>("/api/accounts");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [issuedSecret, setIssuedSecret] = useState<{ label: string; password: string } | null>(null);

  async function createAccount(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setIssuedSecret(null);
    try {
      const created = await request<{ id: string; password: string }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify({ display_name: displayName, email }),
      });
      setIssuedSecret({
        label: `Kata sandi sementara untuk ${displayName} (${email})`,
        password: created.password,
      });
      setDisplayName("");
      setEmail("");
      await res.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function mutateAccount(row: ResponderRow, action: "activate" | "deactivate" | "reset") {
    setActionId(`${row.id}:${action}`);
    setError("");
    setIssuedSecret(null);
    try {
      const result = await request<{ ok: boolean; password?: string }>("/api/accounts", {
        method: "PATCH",
        body: JSON.stringify({ id: row.id, action }),
      });
      if (result.password) {
        setIssuedSecret({
          label: `Kata sandi sementara baru untuk ${row.display_name}`,
          password: result.password,
        });
      }
      await res.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      setActionId(null);
    }
  }

  const rows = res.data ?? [];

  return (
    <>
      <PageTitle
        title="Akun relawan lapangan"
        description="Buat akun baru, aktifkan atau nonaktifkan akses, dan lakukan reset kata sandi sementara untuk relawan posko."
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

      {issuedSecret && (
        <Panel className="mb-5 space-y-3">
          <AlertBanner variant="success" title={issuedSecret.label}>
            Salin kata sandi sementara ini dan serahkan lewat kanal aman. Kata sandi hanya ditampilkan satu kali dan wajib diganti saat relawan masuk.
          </AlertBanner>
          <CopyField
            content="secret"
            value={issuedSecret.password}
            label="Kata sandi sementara relawan"
            copyLabel="Salin"
            copiedLabel="Tersalin"
          />
        </Panel>
      )}

      {error && (
        <div className="mb-5">
          <AlertBanner variant="danger" title="Permintaan akun belum berhasil" dismissible onOpenChange={(o) => !o && setError("")}>
            {error}
          </AlertBanner>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <Panel className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <UserPlus size={18} strokeWidth={1.5} /> Buat akun relawan
          </h2>
          <form onSubmit={createAccount} className="space-y-4">
            <Input
              label="Nama lengkap / tim"
              placeholder="Contoh: Relawan Sektor Utara"
              required
              minLength={2}
              maxLength={150}
              value={displayName}
              onValueChange={setDisplayName}
            />
            <Input
              label="Email instansi / relawan"
              type="email"
              placeholder="relawan@instansi.id"
              required
              value={email}
              onValueChange={setEmail}
            />
            <Button type="submit" size="lg" className="w-full" loading={busy} leadingIcon={<UserPlus size={16} />}>
              Buat akun & kata sandi sementara
            </Button>
          </form>
          <p className="text-xs leading-5 text-fg-muted">
            Pembuatan akun dicatat otomatis ke log aktivitas. Relawan baru otomatis diminta mengganti kata sandi pada login pertama.
          </p>
        </Panel>

        <Panel className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users size={18} strokeWidth={1.5} /> Daftar relawan
            </h2>
            <Badge tone="neutral" size="sm">
              {rows.length} akun
            </Badge>
          </div>

          {res.loading && !res.data ? (
            <SkeletonLayout layout="list" rows={4} label="Memuat daftar akun relawan" />
          ) : res.error ? (
            <EmptyState
              variant="error"
              title="Daftar akun gagal dimuat"
              description={res.error}
              primaryAction={{ label: "Coba kembali", onClick: () => void res.reload(), loading: res.loading }}
            />
          ) : !rows.length ? (
            <EmptyState
              size="sm"
              title="Belum ada akun relawan"
              description="Buat akun relawan di panel kiri agar tim lapangan dapat mengirim laporan kondisi jalan."
            />
          ) : (
            <>
            <AnimatedList
              items={rows.map((row) => ({
                id: row.id,
                title: row.display_name,
                description: `Dibuat ${dateTime(row.created_at)}`,
                meta: row.is_active ? "Aktif" : "Nonaktif",
                badge: <Badge tone={row.is_active ? "success" : "danger"} size="sm">{row.is_active ? "Aktif" : "Nonaktif"}</Badge>,
                data: row,
              }))}
              onItemSelect={(item) => item.data && mutateAccount(item.data, "reset")}
              animation="pop" maxHeight={520} radius={14} gap={8} stagger={0.03}
              showGradients displayScrollbar={false} selectOnHover={false} enableArrowNavigation
              itemClassName="py-3.5"
            />
            {rows.map((row) => (
              <div key={`${row.id}-actions`} className="-mt-2 mb-2 flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      leadingIcon={<KeyRound size={14} />}
                      loading={actionId === `${row.id}:reset`}
                      disabled={actionId !== null}
                      onClick={() => void mutateAccount(row, "reset")}
                    >
                      Reset sandi
                    </Button>
                    {row.is_active ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon={<UserX size={14} />}
                        loading={actionId === `${row.id}:deactivate`}
                        disabled={actionId !== null}
                        onClick={() => void mutateAccount(row, "deactivate")}
                      >
                        Nonaktifkan
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<UserCheck size={14} />}
                        loading={actionId === `${row.id}:activate`}
                        disabled={actionId !== null}
                        onClick={() => void mutateAccount(row, "activate")}
                      >
                        Aktifkan
                      </Button>
                    )}
              </div>
            ))}
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
