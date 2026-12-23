/** The yes/no split bar. Teal is yes, violet is no; the numbers carry the meaning for colour-blind readers. */
export function CrowdBar({ yes, yesLabel, noLabel }: { yes: number; yesLabel: string; noLabel: string }) {
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-side-b" aria-hidden="true">
        <span className="block h-full w-full origin-left bg-side-a transition-transform duration-[var(--cn-duration-reveal)] ease-[var(--cn-ease-out)]" style={{ transform: `scaleX(${yes / 100})` }} />
      </div>
      <div className="mt-1 flex justify-between text-caption font-semibold tabular">
        <span className="text-side-a-text">{yesLabel}</span>
        <span className="text-side-b-text">{noLabel}</span>
      </div>
    </div>
  );
}

/**
 * Where the split bar goes before real calls exist (real numbers only): an invitation, never a made-up percent.
 * No empty track: it read as a broken gap (zack, 2026-12-23).
 */
export function NoCrowdBar({ label }: { label: string }) {
  return (
    <p className="m-0 text-body-sm font-semibold text-ink-2">{label}</p>
  );
}
