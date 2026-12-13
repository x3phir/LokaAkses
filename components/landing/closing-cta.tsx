import Link from "next/link";
import { ArrowRight } from "lucide-react";

// Adapted from Tailark Dusk Call to Action One (MIT):
// https://github.com/tailark/blocks/blob/main/registry/bases/base/dusk/blocks/call-to-action/one.tsx
export function ClosingCta() {
  return (
    <section className="border-t border-[var(--border-soft)] py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-medium text-fg-muted">Mulai dari peta</p>
          <h2 className="mt-4 text-balance text-4xl font-semibold leading-[1.07] tracking-[-0.055em] sm:text-5xl">
            Akses yang lebih jelas dimulai dari informasi yang sama.
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-sm leading-7 text-fg-muted">
            Buka peta untuk melihat kondisi wilayah, atau masuk ke ruang kerja lapangan untuk berkontribusi.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/peta" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--inverse)] px-5 text-sm font-medium text-[var(--inverse-fg)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]">
              Buka peta <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
            <Link href="/masuk" className="inline-flex min-h-11 items-center rounded-full bg-surface px-5 text-sm font-medium text-fg shadow-[var(--shadow-btn-secondary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--select)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]">
              Masuk posko
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
