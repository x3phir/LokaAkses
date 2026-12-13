"use client";

import Link from "next/link";
import { ArrowUpRight, ClipboardCheck, MapPinned, Route, ShieldCheck } from "lucide-react";

// Adapted from Watermelon UI Feature 2 (MIT): https://ui.watermelon.sh/block/feature-2
// Its two-column story, disclosure list, and layered product preview are tailored to LokaAkses.
const questions = [
  {
    title: "Apa yang bisa dipantau?",
    answer: "Jaringan jalan, desa, fasilitas vital, potensi gangguan, dan laporan lapangan tersedia dalam konteks peta yang sama.",
  },
  {
    title: "Bagaimana data diperbarui?",
    answer: "Peta memakai data yang tersedia pada aplikasi. Saat koneksi atau sumber data terganggu, statusnya ditampilkan agar keputusan tidak bertumpu pada angka yang kedaluwarsa.",
  },
];

export function FeatureBlock() {
  return (
    <section id="produk" className="border-t border-[var(--border-soft)] py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-2 lg:gap-20">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-subtle px-3 py-1.5 text-xs font-medium text-fg-muted">
            <span className="size-1.5 rounded-full bg-[var(--select)]" /> Satu konteks wilayah
          </span>
          <h2 className="mt-6 max-w-lg text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.055em] sm:text-5xl">
            Dari data yang tersebar ke keputusan yang lebih jelas.
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-fg-muted sm:text-base">
            LokaAkses mempertemukan peta, kondisi akses, fasilitas vital, dan laporan relawan sehingga tim melihat situasi yang sama.
          </p>
          <div className="mt-8 space-y-2">
            {questions.map(({ title, answer }) => (
              <details key={title} className="group rounded-2xl bg-subtle px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] [&::-webkit-details-marker]:hidden">
                  {title}<span className="text-xl leading-none text-fg-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                </summary>
                <p className="pt-3 text-sm leading-6 text-fg-muted">{answer}</p>
              </details>
            ))}
          </div>
          <Link href="/peta" className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--inverse)] px-5 text-sm font-medium text-[var(--inverse-fg)] outline-none transition-transform hover:scale-[1.02] focus-visible:ring-2 focus-visible:ring-[var(--select)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]">
            Jelajahi peta <ArrowUpRight size={16} strokeWidth={1.5} />
          </Link>
        </div>

        <div className="relative min-h-[450px] overflow-hidden rounded-[22px] bg-subtle p-5 sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_55%_45%,var(--select-soft),transparent_67%)]" />
          <div className="relative mx-auto grid max-w-md gap-3">
            <PreviewCard icon={MapPinned} eyebrow="01 · Pantau" title="Peta konektivitas" detail="Desa, jalan, dan wilayah dalam satu tampilan" href="/peta" />
            <div className="ml-5 h-5 border-l border-dashed border-[var(--track-strong)] sm:ml-9" aria-hidden />
            <PreviewCard icon={ShieldCheck} eyebrow="02 · Pahami" title="Kerentanan akses" detail="Kenali koridor yang perlu perhatian" href="/kerentanan" inset />
            <div className="ml-5 h-5 border-l border-dashed border-[var(--track-strong)] sm:ml-9" aria-hidden />
            <PreviewCard icon={ClipboardCheck} eyebrow="03 · Tindak" title="Pemeriksaan lapangan" detail="Catat temuan dan tindak lanjut bersama" href="/masuk" />
          </div>
          <div className="relative mx-auto mt-8 flex max-w-md items-center gap-3 rounded-xl border border-[var(--border-soft)] bg-surface px-4 py-3 text-xs text-fg-muted shadow-[var(--shadow-card)]">
            <Route size={17} strokeWidth={1.5} className="shrink-0 text-[var(--select-text)]" />
            Dari peta ke langkah lapangan, tanpa kehilangan konteks.
          </div>
        </div>
      </div>
    </section>
  );
}

function PreviewCard({ icon: Icon, eyebrow, title, detail, href, inset = false }: {
  icon: typeof MapPinned;
  eyebrow: string;
  title: string;
  detail: string;
  href: string;
  inset?: boolean;
}) {
  return (
    <Link href={href} className={`group flex items-start gap-4 rounded-2xl bg-surface p-5 shadow-[var(--shadow-card)] outline-none transition-transform motion-safe:hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-[var(--select)] ${inset ? "sm:ml-8" : ""}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg"><Icon size={20} strokeWidth={1.5} /></span>
      <span className="min-w-0 flex-1"><span className="block text-xs text-fg-muted">{eyebrow}</span><span className="mt-1 block text-base font-semibold text-fg">{title}</span><span className="mt-1 block text-xs leading-5 text-fg-muted">{detail}</span></span>
      <ArrowUpRight size={17} strokeWidth={1.5} className="shrink-0 text-fg-muted transition-colors group-hover:text-fg" />
    </Link>
  );
}
