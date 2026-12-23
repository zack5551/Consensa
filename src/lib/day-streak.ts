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

/** The Monday that starts `day`'s week, as YYYY-MM-DD (weeks run Monday to Sunday, as in Canada's calendars). */
export function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function previousWeek(monday: string): string {
  const d = new Date(`${monday}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

/**
 * Weeks in a row with at least one call, ending this week. A run whose last call was last week still counts (there
 * are days left to keep it going); an older one is over. Weekly on purpose: one call a week keeps it, so it rewards
 * coming back without pushing anyone to play every day. It has no value and unlocks nothing.
 */
export function weekStreak(days: readonly string[], today: string): number {
  const weeks = new Set(days.map(weekOf));
  let week = weekOf(today);
  if (!weeks.has(week)) week = previousWeek(week);
  let n = 0;
  while (weeks.has(week)) {
    n += 1;
    week = previousWeek(week);
  }
  return n;
}

/** The last `n` weeks, oldest first, each true when it had at least one call: the small bars beside the streak. */
export function recentWeeks(days: readonly string[], today: string, n: number): boolean[] {
  const weeks = new Set(days.map(weekOf));
  const out: boolean[] = [];
  let week = weekOf(today);
  for (let i = 0; i < n; i++) {
    out.unshift(weeks.has(week));
    week = previousWeek(week);
  }
  return out;
}
