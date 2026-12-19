/**
 * The Today streak: how many days in a row this browser made at least one call (Toronto calendar days).
 * Pure so it's unit-tested; the browser keeps the list of days next to the calls (see calls-store.ts).
 */

/** Keep about a year of days: enough for any streak worth showing, small enough for localStorage. */
export const MAX_DAYS = 400;

/** Today's date in Toronto, as YYYY-MM-DD. */
export function torontoDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day list with `today` added once, sorted, trimmed to the most recent MAX_DAYS. Bad entries are dropped. */
export function addDay(days: readonly string[], today: string): string[] {
  return [...new Set([...days.filter((d) => DAY.test(d)), today])].sort().slice(-MAX_DAYS);
}

function previousDay(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Days in a row with a call, ending today. A run that ended yesterday still counts (the person has until midnight
 * to keep it going); one that ended earlier is over, so the streak is 0.
 */
export function dayStreak(days: readonly string[], today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : previousDay(today);
  let n = 0;
  while (set.has(day)) {
    n += 1;
    day = previousDay(day);
  }
  return n;
}
