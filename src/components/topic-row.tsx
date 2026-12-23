"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export type TopicRowItem = { href: string; label: string; active?: boolean; accent?: boolean };

type Props = {
  items: readonly TopicRowItem[];
  /** Names the row for screen readers, e.g. "Topics". */
  label: string;
  previous: string;
  next: string;
};

/**
 * The section bar under the masthead, like a news site's: one line of topics that scrolls sideways. On a computer an
 * arrow at each end shows only when there is more to see; on a phone it swipes. It never moves by itself.
 */
export function TopicRow({ items, label, previous, next }: Props) {
  const track = useRef<HTMLUListElement>(null);
  const [canBack, setCanBack] = useState(false);
  const [canOn, setCanOn] = useState(false);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    setCanBack(el.scrollLeft > 2);
    setCanOn(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    el?.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      el?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const move = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: reduce ? "auto" : "smooth" });
  };

  const arrow = "absolute top-1/2 hidden size-9 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-card press not-disabled:hover:bg-sunken sm:grid";

  return (
    <nav aria-label={label} className="relative min-w-0 border-t-2 border-ink">
      <ul ref={track} className="scroll-row m-0 flex list-none gap-x-6 overflow-x-auto p-0 text-body-sm font-semibold whitespace-nowrap sm:px-0">
        {items.map((item) => (
          <li key={item.href + item.label} className="shrink-0">
            <Link
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`inline-block border-b-2 py-2 underline-offset-4 hover:underline ${
                item.active ? "border-ink text-ink" : item.accent ? "border-transparent text-canada" : "border-transparent text-ink-2 hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      {canBack && (
        <button type="button" onClick={() => move(-1)} aria-label={previous} className={`${arrow} left-0`}>
          <Chevron className="rotate-180" />
        </button>
      )}
      {canOn && (
        <button type="button" onClick={() => move(1)} aria-label={next} className={`${arrow} right-0`}>
          <Chevron />
        </button>
      )}
    </nav>
  );
}

function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
