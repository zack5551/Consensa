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
    // A small line, not a box: the page keeps to its questions (zack, 2026-12-23: nothing cluttered).
    <div className="grid content-start gap-0.5 sm:text-right">
      <p className="m-0 text-body-sm font-bold text-ink tabular" aria-live="polite">{label}</p>
      <p className="m-0 text-caption text-ink-2">{hint}</p>
    </div>
  );
}
