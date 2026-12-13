"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ClipboardCheck, Database, FileCheck2, Map, Menu, Network, Route, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AnnouncementPill } from "@/components/uistacks/announcement-pill";
import { ThemeToggle } from "@/components/uistacks/theme-toggle";
import { BrandBadge } from "@/components/brand-logo";
import { MapView } from "@/components/map-view";
import { useApp } from "@/components/providers";
import { FeatureBlock } from "./feature-block";
import { ClosingCta } from "./closing-cta";

const navigation = [
  { label: "Produk", href: "#produk" },
  { label: "Cara kerja", href: "#cara-kerja" },
  { label: "Data wilayah", href: "#data-wilayah" },
  { label: "Tentang", href: "/tentang" },
];

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]";

export function LandingPage() {
  const { profile, theme, setTheme, data, analysis, loading, error, cached } = useApp();
  const reduce = useReducedMotion();
  const regionCount = data?.regions.length;
  const villageCount = data?.villages.length;
  const activeFacilityCount = data?.facilities.filter((facility) => facility.is_active).length;

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <a href="#konten-utama" className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[3000] focus:not-sr-only focus:rounded-lg focus:bg-surface focus:p-3 focus:text-fg">
        Lewati navigasi
      </a>
      <header className="relative z-20 border-b border-[var(--border-soft)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/" aria-label="Beranda LokaAkses" className={`flex shrink-0 items-center gap-2.5 rounded-lg ${focusRing}`}>
            <BrandBadge size="sm" /><span className="text-sm font-semibold tracking-tight">LokaAkses</span>
          </Link>
          <nav aria-label="Navigasi landing page" className="hidden items-center gap-7 md:flex">
            {navigation.map((item) => <Link key={item.href} href={item.href} className={`rounded-md text-sm text-fg-muted transition-colors hover:text-fg ${focusRing}`}>{item.label}</Link>)}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle value={theme} onValueChange={setTheme} aria-label="Tema tampilan" lightLabel="Mode terang" darkLabel="Mode gelap" />
            {profile ? <Link href={profile.role === "admin" ? "/koordinator/verifikasi" : "/relawan/pemeriksaan"} className={`hidden rounded-full px-3 py-2 text-sm text-fg-muted transition-colors hover:text-fg sm:inline-flex ${focusRing}`}>Buka ruang kerja</Link> : <Link href="/masuk" className={`hidden rounded-full px-3 py-2 text-sm text-fg-muted transition-colors hover:text-fg sm:inline-flex ${focusRing}`}>Masuk</Link>}
            <Link href="/peta" className={`hidden min-h-9 items-center gap-2 rounded-full bg-[var(--inverse)] px-4 text-sm font-medium text-[var(--inverse-fg)] sm:inline-flex ${focusRing}`}>
              Buka peta <ArrowUpRight size={15} strokeWidth={1.5} />
            </Link>
            <details className="group relative md:hidden">
              <summary aria-label="Buka navigasi" className={`grid size-9 cursor-pointer list-none place-items-center rounded-full bg-subtle [&::-webkit-details-marker]:hidden ${focusRing}`}><Menu size={18} strokeWidth={1.5} /></summary>
              <nav aria-label="Navigasi mobile" className="absolute right-0 top-11 z-30 grid w-52 gap-1 rounded-2xl bg-raised p-2 shadow-[var(--shadow-overlay)]">
                {navigation.map((item) => <Link key={item.href} href={item.href} className={`rounded-xl px-3 py-2.5 text-sm text-fg hover:bg-subtle ${focusRing}`}>{item.label}</Link>)}
                <Link href="/peta" className={`rounded-xl bg-[var(--inverse)] px-3 py-2.5 text-sm font-medium text-[var(--inverse-fg)] ${focusRing}`}>Buka peta</Link>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main id="konten-utama">
        <section className="relative isolate overflow-hidden pt-20 sm:pt-28">
          <div className="pointer-events-none absolute left-1/2 top-0 -z-10 h-[380px] w-[min(90vw,800px)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse,var(--select-soft),transparent_70%)] opacity-65" />
          <motion.div initial={reduce ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mx-auto max-w-3xl px-6 text-center">
            <AnnouncementPill tag="LokaAkses" href="/tentang">Memahami akses wilayah, bersama</AnnouncementPill>
            <h1 className="mx-auto mt-8 max-w-2xl text-balance text-[clamp(2.9rem,7vw,4.8rem)] font-semibold leading-[1.02] tracking-[-0.065em]">
              Akses lebih jelas.<br />Tindakan lebih cepat.
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-fg-muted sm:text-base">
              Pantau konektivitas wilayah, kenali titik rentan, dan tentukan prioritas pemulihan dalam satu ruang kerja.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link href="/peta" className={`inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--inverse)] px-5 text-sm font-medium text-[var(--inverse-fg)] transition-transform motion-safe:hover:scale-[1.02] ${focusRing}`}>Jelajahi peta <ArrowRight size={16} strokeWidth={1.5} /></Link>
              <Link href="#cara-kerja" className={`inline-flex min-h-11 items-center rounded-full bg-surface px-5 text-sm font-medium text-fg shadow-[var(--shadow-btn-secondary)] ${focusRing}`}>Lihat cara kerja</Link>
            </div>
            <p className="mt-5 text-xs text-fg-muted">Akses publik tersedia tanpa akun · Koridor Cisarua</p>
          </motion.div>

          <motion.div initial={reduce ? false : { opacity: 0, y: 25 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, delay: 0.08 }} className="mx-auto mt-14 max-w-6xl px-4 sm:px-6">
            <div className="overflow-hidden rounded-t-[22px] bg-surface shadow-[var(--shadow-overlay)] ring-1 ring-[var(--border-soft)]">
              <div className="flex h-12 items-center justify-between border-b border-[var(--border-soft)] px-4 sm:px-5">
                <span className="flex items-center gap-2 text-xs font-medium"><Map size={16} strokeWidth={1.5} /> Peta konektivitas <span className="hidden font-normal text-fg-muted sm:inline">/ Koridor Cisarua</span></span>
                <Link href="/peta" className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-fg-muted hover:text-fg ${focusRing}`}>Buka aplikasi <ArrowUpRight size={14} /></Link>
              </div>
              <div className="grid h-[340px] sm:h-[460px] md:grid-cols-[200px_minmax(0,1fr)] lg:h-[490px]">
                <aside className="hidden border-r border-[var(--border-soft)] bg-surface p-4 md:block">
                  <p className="text-xs font-medium text-fg-muted">Ruang koordinasi</p>
                  <div className="mt-5 space-y-1 text-xs">
                    <PreviewNav icon={Map} label="Peta konektivitas" href="/peta" active />
                    <PreviewNav icon={Network} label="Kerentanan akses" href="/kerentanan" />
                    <PreviewNav icon={Database} label="Data resmi" href="/data-resmi" />
                    <PreviewNav icon={ClipboardCheck} label="Pemeriksaan" href="/masuk" />
                  </div>
                  <div className="mt-8 rounded-xl bg-subtle p-3 text-xs leading-5 text-fg-muted">Informasi wilayah dalam satu pandangan.</div>
                </aside>
                <div className="relative min-w-0">
                  <div className="absolute inset-0"><MapView /></div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--bg)]/75 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center sm:inset-x-5 sm:bottom-5">
                    <div className="w-full max-w-sm rounded-2xl bg-surface/95 p-4 text-fg shadow-[var(--shadow-overlay)] backdrop-blur-md">
                      <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold">Pantauan wilayah</p><span className="rounded-full bg-[var(--success-soft)] px-2 py-1 text-xs text-[var(--success-text)]">{cached ? "Data tersimpan" : loading && !data ? "Memuat" : data ? "Tersedia" : "Menunggu data"}</span></div>
                      {error && !data ? <p role="status" className="mt-3 text-xs leading-5 text-[var(--warning-text)]">Data belum dapat dimuat. Peta dasar tetap dapat dijelajahi.</p> : <div className="mt-3 grid grid-cols-3 gap-3 text-center"><PreviewStat value={regionCount} label="Wilayah" loading={loading} /><PreviewStat value={villageCount} label="Desa" loading={loading} /><PreviewStat value={activeFacilityCount} label="Fasilitas aktif" loading={loading} /></div>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        <div className="border-y border-[var(--border-soft)] bg-subtle/40">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-7 text-xs text-fg-muted sm:justify-between">
            <span className="font-medium text-fg">Satu alur untuk setiap peran</span><span>Pengunjung</span><span>Relawan lapangan</span><span>Koordinator posko</span>
          </div>
        </div>

        <FeatureBlock />

        <section id="cara-kerja" className="border-t border-[var(--border-soft)] py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl"><p className="text-xs font-medium text-fg-muted">Cara kerja</p><h2 className="mt-4 text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-5xl">Dari kondisi di peta ke langkah di lapangan.</h2><p className="mt-5 max-w-xl text-sm leading-7 text-fg-muted">Tiga langkah yang menghubungkan informasi wilayah dengan tindakan tim.</p></div>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              <ProcessCard number="01" icon={Database} title="Pantau" description="Lihat data wilayah, jalan, dan fasilitas vital pada peta konektivitas." href="/peta" />
              <ProcessCard number="02" icon={ShieldCheck} title="Periksa" description="Cocokkan indikasi gangguan dengan data resmi dan pemeriksaan lapangan." href="/data-resmi" />
              <ProcessCard number="03" icon={Route} title="Prioritaskan" description="Gunakan kondisi terbaru untuk memilih area dan rute yang perlu ditindaklanjuti." href="/kerentanan" />
            </div>
          </div>
        </section>

        <section id="data-wilayah" className="border-t border-[var(--border-soft)] py-20 sm:py-28">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div><p className="text-xs font-medium text-fg-muted">Data wilayah</p><h2 className="mt-4 text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-5xl">Angka yang mengikuti kondisi aplikasi.</h2><p className="mt-5 max-w-md text-sm leading-7 text-fg-muted">Ringkasan ini membaca data yang tersedia pada LokaAkses. Saat data belum tersedia, kami menampilkan statusnya dengan jelas.</p><Link href="/kerentanan" className={`mt-7 inline-flex items-center gap-2 rounded-md text-sm font-medium text-[var(--select-text)] ${focusRing}`}>Lihat analisis kerentanan <ArrowRight size={16} /></Link></div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3"><Metric label="Wilayah" value={regionCount} loading={loading} /><Metric label="Desa" value={villageCount} loading={loading} /><Metric label="Fasilitas aktif" value={activeFacilityCount} loading={loading} /></div>
            {error && <p role="status" className="text-xs text-[var(--warning-text)] lg:col-start-2">{data ? "Menampilkan data tersimpan; pembaruan terbaru belum tersedia." : "Data wilayah belum dapat dimuat saat ini."}</p>}
            {!loading && !error && data && !analysis?.available && <p className="text-xs text-fg-muted lg:col-start-2">Analisis akses belum tersedia untuk data saat ini.</p>}
          </div>
        </section>

        <ClosingCta />
      </main>

      <footer className="border-t border-[var(--border-soft)] bg-subtle/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:grid-cols-[1.3fr_1fr_1fr]">
          <div><Link href="/" className={`inline-flex items-center gap-2.5 rounded-lg ${focusRing}`}><BrandBadge size="sm" /><span className="text-sm font-semibold">LokaAkses</span></Link><p className="mt-4 max-w-xs text-sm leading-6 text-fg-muted">Informasi konektivitas dan akses wilayah untuk keputusan yang lebih jelas.</p></div>
          <FooterLinks title="Jelajahi" links={[{ label: "Peta konektivitas", href: "/peta" }, { label: "Kerentanan akses", href: "/kerentanan" }, { label: "Data resmi", href: "/data-resmi" }]} />
          <FooterLinks title="LokaAkses" links={[{ label: "Tentang", href: "/tentang" }, { label: "Masuk posko", href: "/masuk" }]} />
        </div>
        <div className="mx-auto max-w-6xl border-t border-[var(--border-soft)] px-6 py-5 text-xs text-fg-muted">© {new Date().getFullYear()} LokaAkses</div>
      </footer>
    </div>
  );
}

function PreviewNav({ icon: Icon, label, href, active = false }: { icon: typeof Map; label: string; href: string; active?: boolean }) {
  return <Link href={href} className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 transition-colors hover:bg-subtle hover:text-fg ${focusRing} ${active ? "bg-subtle font-medium text-fg" : "text-fg-muted"}`}><Icon size={15} strokeWidth={1.5} />{label}</Link>;
}

function PreviewStat({ value, label, loading }: { value?: number; label: string; loading: boolean }) {
  return <div><p className="text-lg font-semibold tabular-nums">{loading && value === undefined ? "…" : value === undefined ? "—" : value.toLocaleString("id-ID")}</p><p className="text-xs text-fg-muted">{label}</p></div>;
}

function ProcessCard({ number, icon: Icon, title, description, href }: { number: string; icon: typeof Map; title: string; description: string; href: string }) {
  return <Link href={href} className={`group flex min-h-56 flex-col rounded-[20px] bg-surface p-6 shadow-[var(--shadow-card)] transition-transform motion-safe:hover:-translate-y-1 ${focusRing}`}><div className="flex items-center justify-between text-fg-muted"><Icon size={20} strokeWidth={1.5} /><span className="text-xs tabular-nums">{number}</span></div><h3 className="mt-auto text-lg font-semibold text-fg">{title}</h3><p className="mt-2 text-sm leading-6 text-fg-muted">{description}</p><ArrowUpRight size={16} className="mt-4 text-fg-muted transition-colors group-hover:text-fg" /></Link>;
}

function Metric({ label, value, loading }: { label: string; value?: number; loading: boolean }) {
  return <div className="min-h-36 rounded-[20px] bg-surface p-5 shadow-[var(--shadow-card)]"><FileCheck2 size={18} strokeWidth={1.5} className="text-[var(--select-text)]" /><p className="mt-5 text-3xl font-semibold tabular-nums tracking-tight">{loading && value === undefined ? "…" : value === undefined ? "—" : value.toLocaleString("id-ID")}</p><p className="mt-1 text-sm text-fg-muted">{label}</p></div>;
}

function FooterLinks({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return <div><h3 className="text-sm font-medium">{title}</h3><ul className="mt-4 space-y-3">{links.map((link) => <li key={link.href}><Link href={link.href} className={`text-sm text-fg-muted transition-colors hover:text-fg ${focusRing}`}>{link.label}</Link></li>)}</ul></div>;
}
