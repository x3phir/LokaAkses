"use client";

import { useEffect, useId, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";

export function Modal({ open, title, onClose, children, size = "md" }: { open: boolean; title: string; onClose: () => void; children: ReactNode; size?: "sm" | "md" | "lg" }) {
  const titleId = useId();
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => { document.body.style.overflow = previous; document.removeEventListener("keydown", key); };
  }, [open, onClose]);
  return <AnimatePresence>
    {open && <motion.div className="fixed inset-0 z-[3000] flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-6" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.section role="dialog" aria-modal="true" aria-labelledby={titleId} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: .98 }} transition={{ duration: reduce ? 0 : .18 }} className={`flex max-h-[min(86dvh,760px)] w-full flex-col overflow-hidden rounded-[20px] bg-surface text-fg shadow-[var(--shadow-overlay)] ${size === "sm" ? "max-w-md" : size === "lg" ? "max-w-3xl" : "max-w-xl"}`}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-soft)] px-5 py-4"><h2 id={titleId} className="min-w-0 truncate text-base font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Tutup detail" className="grid size-9 shrink-0 place-items-center rounded-full text-fg-muted hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fg)]/30"><X size={18} /></button></header>
        <div className="min-h-0 overflow-y-auto p-5">{children}</div>
      </motion.section>
    </motion.div>}
  </AnimatePresence>;
}
