"use client";

import { useSyncExternalStore } from "react";
import { readWeekStreak, subscribeCalls } from "@/lib/calls-store";

type Props = { many: string; one: string; none: string; hint: string };

/**
 * Today's weekly streak, from this browser's own call days (never a made-up number). The server doesn't know it, so it
 * renders an empty line of the same height and the number fills in on load.
 */
export function TodayStreak({ many, one, none, hint }: Props) {
  const n = useSyncExternalStore(subscribeCalls, readWeekStreak, () => null);
  const label = n === null ? "\u00a0" : n === 0 ? none : n === 1 ? one : many.replace("{n}", String(n));
  return (
    <div className="grid content-start gap-1 rounded-card border border-line bg-surface shadow-card p-4 sm:min-w-[220px]">
      <p className="m-0 font-display text-title font-bold tabular" aria-live="polite">{label}</p>
      <p className="m-0 text-body-sm text-ink-2">{hint}</p>
    </div>
  );
}
