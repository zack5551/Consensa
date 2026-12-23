/**
 * The call sheet: a once-a-day card with how often your calls landed on the right side, the answers since your last
 * visit as ✓ / ✕ boxes, your best call in plain words, and your weekly streak. Pure functions over answered questions
 * joined with the calls saved in this browser (see come-back.ts), so the person's own numbers never leave their device.
 * Accuracy only: no points, nothing to win, nothing with any value.
 */
import type { AnsweredCall, AnsweredQuestion } from "./come-back";

export const ranges = ["week", "month", "year", "all"] as const;
export type Range = (typeof ranges)[number];

const DAY_MS = 24 * 60 * 60 * 1000;
const rangeDays: Record<Range, number> = { week: 7, month: 30, year: 365, all: Number.POSITIVE_INFINITY };

/** The calls whose official answer came out inside the range, counted back from `now`. */
export function inRange<T extends AnsweredQuestion>(calls: readonly AnsweredCall<T>[], range: Range, now: Date): AnsweredCall<T>[] {
  const from = now.getTime() - rangeDays[range] * DAY_MS;
  return calls.filter((c) => {
    const at = Date.parse(c.publishedAt);
    return at > from && at <= now.getTime();
  });
}

export type Tally = { right: number; n: number; percent: number | null };

/**
 * How many calls landed on the right side. A call of exactly 50% sat on neither side, so it isn't counted either way.
 * `percent` is null with nothing to count, so the card never shows a made-up 0%.
 */
export function tally(calls: readonly Pick<AnsweredCall, "verdict">[]): Tally {
  const right = calls.filter((c) => c.verdict === "calledIt").length;
  const n = right + calls.filter((c) => c.verdict === "missed").length;
  return { right, n, percent: n === 0 ? null : Math.round((right / n) * 100) };
}

/** The most confident call that landed on the right side (furthest from 50%), newest first on a tie; null when none did. */
export function bestCall<T extends AnsweredQuestion>(calls: readonly AnsweredCall<T>[]): AnsweredCall<T> | null {
  let best: AnsweredCall<T> | null = null;
  for (const c of calls) {
    if (c.verdict !== "calledIt") continue;
    const sure = Math.abs(c.you - 50);
    const bestSure = best === null ? -1 : Math.abs(best.you - 50);
    if (sure > bestSure || (sure === bestSure && best !== null && c.publishedAt > best.publishedAt)) best = c;
  }
  return best;
}

/** Most boxes the card shows in one row. */
export const MAX_BOXES = 8;

/**
 * The boxes, oldest on the left: the answers since the last visit, or, when there are none (opened from My record),
 * the latest answers. Newest kept when there are more than fit.
 */
export function boxes<T extends AnsweredQuestion>(unseen: readonly AnsweredCall<T>[], all: readonly AnsweredCall<T>[]): { items: AnsweredCall<T>[]; sinceLastVisit: boolean } {
  const newestFirst = (list: readonly AnsweredCall<T>[]) => [...list].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
  const sinceLastVisit = unseen.length > 0;
  return { items: newestFirst(sinceLastVisit ? unseen : all).slice(0, MAX_BOXES).reverse(), sinceLastVisit };
}

/** "80% Yes" / "70% No": the call said on the side it leaned to, which reads more naturally than "30% Yes". */
export function sideOf(you: number): { side: "yes" | "no"; percent: number } {
  return you >= 50 ? { side: "yes", percent: you } : { side: "no", percent: 100 - you };
}

/**
 * Opens by itself at most once a day (Toronto day), and only when there is something new: an answer to one of your
 * calls since your last visit.
 */
export function shouldOpen(lastShownDay: string | null, today: string, hasNew: boolean): boolean {
  return hasNew && lastShownDay !== today;
}
