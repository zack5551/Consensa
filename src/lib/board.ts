import { fill } from "@/lib/text";
import { BOARD_SPREAD, heatOf, isNew, spreadByHeat } from "@/lib/heat";
import { callsCloseAt, categories, crowdChange, crowdNow, isOpen, questionState, type Category, type Question, type QuestionState } from "@/lib/question";

/**
 * The Board's filters and sorts, kept pure so the server renders the first view and the browser
 * re-filters instantly with the same rules. URL params use these exact values.
 */
export const boardFilters = ["all", "open", "trending", "breaking", "new", "closingSoon", "results", "mine"] as const;
export type BoardFilter = (typeof boardFilters)[number];

export const boardSorts = ["hot", "popular", "closing", "moved"] as const;
export type BoardSort = (typeof boardSorts)[number];

/** Everything a board row needs, serializable so it can cross to the client without the whole Question. */
export type BoardRow = {
  slug: string;
  title: { en: string; fr: string };
  category: Category;
  state: QuestionState;
  crowd: number;
  change: number;
  forecasters: number;
  /** Under 50 live calls: show "<50" (see `publishedCallCount`). */
  fewCalls?: true;
  /** No real crowd yet (real numbers only): the row invites the first calls instead of showing a percent. */
  noCrowd?: true;
  closesAt: string;
  scored: boolean;
  /** The last two weeks of the crowd's chance, for the sparkline. */
  spark: number[];
  /** Heat score (see `heatOf`): the default order. */
  heat: number;
  trending?: true;
  breaking?: true;
  /** Went live in the last two days (see `isNew`). */
  fresh?: true;
  /** Points the crowd moved since yesterday's reading. */
  day: number;
};

export function toBoardRow(q: Question, now: Date, recentCalls = 0): BoardRow {
  const h = heatOf(q, now, recentCalls);
  return {
    slug: q.slug,
    title: q.question,
    category: q.category,
    state: questionState(q, now),
    crowd: crowdNow(q),
    change: crowdChange(q, 7),
    // A day's move on a small crowd can give away one person's call (AEGIS, 2026-12-23): shown only from 50 calls.
    day: q.fewCalls || q.noCrowd ? 0 : crowdChange(q, 1),
    forecasters: q.forecasters,
    ...(q.fewCalls ? { fewCalls: true as const } : {}),
    ...(q.noCrowd ? { noCrowd: true as const } : {}),
    closesAt: callsCloseAt(q),
    scored: q.scored,
    spark: q.history.slice(-14),
    heat: h.score,
    ...(h.trending ? { trending: true as const } : {}),
    ...(h.breaking ? { breaking: true as const } : {}),
    ...(isNew(q, now) ? { fresh: true as const } : {}),
  };
}

export function matchesFilter(row: BoardRow, filter: BoardFilter, called: ReadonlySet<string>): boolean {
  switch (filter) {
    case "all":
      return true;
    case "open":
      return isOpen(row.state);
    case "trending":
      return isOpen(row.state) && row.trending === true;
    case "breaking":
      return isOpen(row.state) && row.breaking === true;
    case "new":
      return isOpen(row.state) && row.fresh === true;
    case "closingSoon":
      return row.state === "closingSoon";
    case "results":
      return !isOpen(row.state);
    case "mine":
      return called.has(row.slug);
  }
}

export function sortRows(rows: readonly BoardRow[], sort: BoardSort): BoardRow[] {
  const copy = [...rows];
  switch (sort) {
    case "hot": {
      // Open questions only get the heat order; ties (and lists with no heat yet) fall back to most called.
      const byCalls = copy.sort((a, b) => b.forecasters - a.forecasters);
      const open = byCalls.filter((r) => isOpen(r.state));
      const settled = byCalls.filter((r) => !isOpen(r.state));
      return [...spreadByHeat(open, BOARD_SPREAD), ...settled];
    }
    case "popular":
      return copy.sort((a, b) => b.forecasters - a.forecasters);
    case "moved":
      return copy.sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || b.forecasters - a.forecasters);
    case "closing":
      // Open questions first, soonest close at the top; settled questions after, most recent first.
      return copy.sort((a, b) => {
        const ao = isOpen(a.state);
        const bo = isOpen(b.state);
        if (ao !== bo) return ao ? -1 : 1;
        const d = Date.parse(a.closesAt) - Date.parse(b.closesAt);
        return ao ? d : -d;
      });
  }
}

export type BoardQuery = { filter: BoardFilter; topic: Category | "all"; sort: BoardSort };

export const defaultBoardQuery: BoardQuery = { filter: "open", topic: "all", sort: "hot" };

/** Reads ?show=&topic=&sort= leniently: anything unknown falls back to the default instead of erroring. */
export function parseBoardQuery(params: { show?: string | null; topic?: string | null; sort?: string | null }): BoardQuery {
  const pick = <T extends string>(value: string | null | undefined, allowed: readonly T[], fallback: T): T =>
    value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
  return {
    filter: pick(params.show, boardFilters, defaultBoardQuery.filter),
    topic: pick(params.topic, ["all", ...categories] as const, "all"),
    sort: pick(params.sort, boardSorts, defaultBoardQuery.sort),
  };
}

/** The query string for a board state, leaving defaults out so shared links stay short. */
export function boardQueryString(q: BoardQuery): string {
  const params = new URLSearchParams();
  if (q.filter !== defaultBoardQuery.filter) params.set("show", q.filter);
  if (q.topic !== "all") params.set("topic", q.topic);
  if (q.sort !== defaultBoardQuery.sort) params.set("sort", q.sort);
  const s = params.toString();
  return s ? `?${s}` : "";
}

export function applyBoardQuery(rows: readonly BoardRow[], q: BoardQuery, called: ReadonlySet<string>): BoardRow[] {
  return sortRows(
    rows.filter((r) => (q.topic === "all" || r.category === q.topic) && matchesFilter(r, q.filter, called)),
    q.sort,
  );
}

/** A move this size or bigger since yesterday puts an open question in "Top movers today". */
export const MOVER_MIN_POINTS = 3;

/** Up to `n` open questions that moved most since yesterday, biggest first. Empty on a quiet day. */
export function topMovers(rows: readonly BoardRow[], n = 3): BoardRow[] {
  return rows
    .filter((r) => isOpen(r.state) && !r.noCrowd && Math.abs(r.day) >= MOVER_MIN_POINTS)
    .sort((a, b) => Math.abs(b.day) - Math.abs(a.day) || b.forecasters - a.forecasters)
    .slice(0, n);
}

/** "Up 7 pts since yesterday" / "Down 1 pt since yesterday", or null when it didn't move. */
export function dayText(n: number, t: { dayUp: string; dayUpOne: string; dayDown: string; dayDownOne: string }): string | null {
  if (n === 0) return null;
  if (n > 0) return n === 1 ? t.dayUpOne : fill(t.dayUp, { n });
  return n === -1 ? t.dayDownOne : fill(t.dayDown, { n: -n });
}

/** How many rows the Board shows at first, and how many more each "Show more" adds. */
export const BOARD_PAGE_SIZE = 20;

/**
 * One page of the filtered list: the rows to render now, how many are still hidden, and how many the next
 * "Show more" reveals. Pure, so the server and the browser agree and it's unit-tested.
 */
export function boardPage<T>(rows: readonly T[], limit: number, pageSize = BOARD_PAGE_SIZE): { visible: T[]; hidden: number; next: number } {
  const visible = rows.slice(0, Math.max(pageSize, limit));
  const hidden = rows.length - visible.length;
  return { visible, hidden, next: Math.min(hidden, pageSize) };
}

/** The Board's 7-day change strings: "1 pt" / "2 pts" in both languages, and "1 point" in the spoken label. */
export type ChangeLabels = {
  change: string;
  changeOne: string;
  noChange: string;
  changeLabel: string;
  changeLabelOne: string;
  changeDownLabel: string;
  changeDownLabelOne: string;
};

/** "+2 pts", "−1 pt" or "No change". The minus is a real minus sign. */
export function changeText(n: number, t: ChangeLabels): string {
  if (n === 0) return t.noChange;
  const size = Math.abs(n);
  return `${n > 0 ? "+" : "−"}${size === 1 ? t.changeOne : fill(t.change, { n: size })}`;
}

/** The screen-reader label for the same change: "Up 1 point over 7 days", "Down 3 points over 7 days". */
export function changeLabel(n: number, t: ChangeLabels): string {
  if (n === 0) return t.noChange;
  if (n > 0) return n === 1 ? t.changeLabelOne : fill(t.changeLabel, { up: n });
  return n === -1 ? t.changeDownLabelOne : fill(t.changeDownLabel, { down: -n });
}
