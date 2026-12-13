export function BrandBadge({
  size = "sm",
  className = "",
}: {
  size?: "sm" | "lg";
  className?: string;
}) {
  const box = size === "lg" ? "size-13 rounded-[16px]" : "size-9 rounded-[11px]";
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden shadow-[var(--shadow-btn-primary)] ring-1 ring-inset ring-black/10 dark:ring-white/12 ${box} ${className}`}
    >
      <img src="/logo_bg_white.jpeg" alt="" className="size-full object-cover dark:hidden" />
      <img src="/logo_bg_black.jpeg" alt="" className="hidden size-full object-cover dark:block" />
    </span>
  );
}
