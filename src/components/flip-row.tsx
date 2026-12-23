"use client";

import { Children, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type FlipRowLabels = {
  /** Names the whole row for screen readers, e.g. "Top questions today". */
  label: string;
  previous: string;
  next: string;
  /** "{n} of {total}", read for each item. */
  itemOf: string;
};

type Props = {
  labels: FlipRowLabels;
  children: ReactNode;
  /**
   * lead: one wide story at a time, round arrows over the picture, dots under it.
   * row: several small items side by side, arrows at the right of the row's heading line.
   */
  variant: "lead" | "row";
  /** For lead: the picture's aspect classes, so the arrows sit centred on it. */
  pictureAspect?: string;
  /** For row: a heading shown on the left of the arrows. */
  heading?: ReactNode;
  className?: string;
};

const fill = (s: string, n: number, total: number) => s.replace("{n}", String(n)).replace("{total}", String(total));

/**
 * Flip through stories like a news site: swipe on a phone, arrows on a computer, the arrow keys too. It moves only
 * when someone presses or swipes, never by itself. Stories out of view are inert, so Tab never lands in one.
 */
export function FlipRow({ labels, children, variant, pictureAspect = "", heading, className = "" }: Props) {
  const items = Children.toArray(children);
  const total = items.length;
  const track = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [visible, setVisible] = useState<boolean[]>(() => items.map((_, i) => i === 0 || variant === "row"));

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const kids = Array.from(el.children) as HTMLElement[];
    const seen = kids.map((k) => {
      const r = k.getBoundingClientRect();
      return r.left >= box.left - 2 && r.right <= box.right + 2;
    });
    setVisible(seen);
    const idx = seen.indexOf(true);
    setFirst(idx < 0 ? 0 : idx);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [measure]);

  const goTo = (i: number) => {
    const el = track.current;
    const kid = el?.children[Math.max(0, Math.min(total - 1, i))] as HTMLElement | undefined;
    if (!el || !kid) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: kid.offsetLeft - el.offsetLeft, behavior: still ? "auto" : "smooth" });
  };
  const shown = visible.filter(Boolean).length || 1;
  const step = variant === "lead" ? 1 : shown;
  const atStart = first <= 0;
  const atEnd = first + shown >= total;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(first + step); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(first - step); }
  };

  const arrow = (dir: "previous" | "next", extra: string) => (
    <button
      type="button"
      aria-label={labels[dir]}
      disabled={dir === "previous" ? atStart : atEnd}
      onClick={() => goTo(dir === "previous" ? first - step : first + step)}
      className={`grid size-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-card press transition-opacity disabled:opacity-40 not-disabled:hover:bg-sunken ${extra}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 ${dir === "previous" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );

  return (
    <section aria-roledescription="carousel" aria-label={labels.label} onKeyDown={onKey} className={`relative grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 ${className}`}>
      {variant === "row" && (
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">{heading}</div>
          {total > shown && (
            <div className="flex shrink-0 gap-2">
              {arrow("previous", "size-9")}
              {arrow("next", "size-9")}
            </div>
          )}
        </div>
      )}

      <div className="relative min-w-0">
        <div ref={track} className={`flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${variant === "row" ? "gap-6" : "gap-4"}`}>
          {items.map((child, i) => (
            <div
              key={i}
              role="group"
              aria-roledescription="slide"
              aria-label={fill(labels.itemOf, i + 1, total)}
              inert={!visible[i]}
              className={`min-w-0 shrink-0 snap-start ${variant === "lead" ? "w-full" : "w-[78%] sm:w-[calc((100%-3rem)/3)]"}`}
            >
              {child}
            </div>
          ))}
        </div>

        {/* Arrows and dots sit on the picture: same aspect box, so they land on its middle and its foot. */}
        {variant === "lead" && total > 1 && (
          <div className={`pointer-events-none absolute inset-x-0 top-0 ${pictureAspect}`}>
            <div className="pointer-events-auto absolute top-1/2 left-3 hidden -translate-y-1/2 sm:block">{arrow("previous", "")}</div>
            <div className="pointer-events-auto absolute top-1/2 right-3 hidden -translate-y-1/2 sm:block">{arrow("next", "")}</div>
            <div className="pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-surface/90 px-2 py-1 shadow-card">
              {items.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={fill(labels.itemOf, i + 1, total)}
                  aria-current={i === first ? "true" : undefined}
                  onClick={() => goTo(i)}
                  className="grid size-6 place-items-center"
                >
                  <span className={`block h-2 rounded-full transition-all ${i === first ? "w-5 bg-ink" : "w-2 bg-ink-3"}`} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
