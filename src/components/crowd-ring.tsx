/**
 * The crowd's split as a ring (the "Clean app" look, 2026-12-22): teal arc for yes, violet for the rest. Decoration
 * only: the number beside it and the split bar carry the meaning for screen readers and colour-blind readers.
 */
export function CrowdRing({ yes, size = "md" }: { yes: number; size?: "sm" | "md" }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const share = Math.min(100, Math.max(0, yes)) / 100;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`shrink-0 -rotate-90 ${size === "sm" ? "size-16" : "size-20 sm:size-28"}`}>
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="14" className="stroke-side-b" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        strokeWidth="14"
        strokeDasharray={`${c * share} ${c}`}
        className="stroke-side-a transition-[stroke-dasharray] duration-[var(--cn-duration-reveal)] ease-[var(--cn-ease-out)]"
      />
    </svg>
  );
}
