"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { EmptyState } from "@/components/empty-state";
import { Sparkline } from "@/components/sparkline";
import { StateBadge } from "@/components/state-badge";
import { YourCallBadge } from "@/components/your-call-badge";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { track } from "@/lib/analytics";
import { applyBoardQuery, BOARD_PAGE_SIZE, boardFilters, boardPage, dayText, boardQueryString, boardSorts, changeLabel, changeText, defaultBoardQuery, parseBoardQuery, type BoardQuery, type BoardRow } from "@/lib/board";
import { readAllCalls, subscribeCalls } from "@/lib/calls-store";
import { formatCount, formatPercent, formatShortDate, formatCallCount } from "@/lib/format";
import { categories, isOpen, type Category } from "@/lib/question";
import { fill } from "@/lib/text";

export type BoardStrings = {
  board: Dictionary["board"];
  browse: Pick<Dictionary["browse"], "sortLabel" | "sorts" | "shown" | "shownOne" | "tableCaption">;
  states: Dictionary["states"];
  question: Pick<Dictionary["question"], "poll" | "yourCall" | "canadaSays" | "firstCallShort" | "firstCall">;
};

type Props = {
  rows: readonly BoardRow[];
  locale: Locale;
  t: BoardStrings;
  /** On a category board the topic is fixed and its chips are hidden. */
  fixedTopic?: Category;
  /** Where "Start with today's five" points in the empty "your calls" state. */
  todayHref: string;
};

/**
 * The dense board: filter, topic and sort, all reflected in the URL so a view can be shared.
 * Desktop gets a scannable table; phones get compact rows with the same information in the same order.
 */
export function BoardView({ rows, locale, t, fixedTopic, todayHref }: Props) {
  const [query, setQuery] = useState<BoardQuery>({ ...defaultBoardQuery, topic: fixedTopic ?? "all" });
  const ids = useId();

  // Read ?show=&topic=&sort= after hydration so the page itself stays static and fast.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const q = parseBoardQuery({ show: p.get("show"), topic: p.get("topic"), sort: p.get("sort") });
    setQuery(fixedTopic ? { ...q, topic: fixedTopic } : q);
  }, [fixedTopic]);

  const slugs = useMemo(() => rows.map((r) => r.slug), [rows]);
  const callsKey = useSyncExternalStore(
    subscribeCalls,
    () => Object.keys(readAllCalls(slugs)).sort().join(","),
    () => "",
  );
  const called = useMemo(() => new Set(callsKey ? callsKey.split(",") : []), [callsKey]);

  const shown = useMemo(() => applyBoardQuery(rows, query, called), [rows, query, called]);

  // Long lists show one page at a time. A new filter, topic or sort starts again at the first page.
  const [limit, setLimit] = useState(BOARD_PAGE_SIZE);
  const page = boardPage(shown, limit);
  const listRef = useRef<HTMLDivElement>(null);
  const focusRow = useRef<number | null>(null);

  // After "Show more", move keyboard focus to the first new question so nobody lands back at the top.
  useEffect(() => {
    const i = focusRow.current;
    if (i === null) return;
    focusRow.current = null;
    const links = listRef.current?.querySelectorAll<HTMLAnchorElement>(`[data-row="${i}"] a[href]`) ?? [];
    Array.from(links).find((a) => a.offsetParent !== null)?.focus();
  }, [limit]);

  function showMore() {
    focusRow.current = page.visible.length;
    setLimit(page.visible.length + BOARD_PAGE_SIZE);
  }

  function update(next: Partial<BoardQuery>) {
    const q = { ...query, ...next, ...(fixedTopic ? { topic: fixedTopic } : {}) };
    setQuery(q);
    setLimit(BOARD_PAGE_SIZE);
    const qs = boardQueryString(fixedTopic ? { ...q, topic: "all" } : q);
    window.history.replaceState(null, "", `${window.location.pathname}${qs}`);
    track("board_filtered", { locale, filter: q.filter, topic: q.topic });
  }

  const pct = (v: number) => formatPercent(v, locale);
  const count =
    page.hidden > 0
      ? fill(t.board.showingOf, { shown: formatCount(page.visible.length, locale), n: formatCount(shown.length, locale) })
      : shown.length === 1
        ? t.browse.shownOne
        : fill(t.browse.shown, { n: formatCount(shown.length, locale) });
  const href = (slug: string) => `/${locale}/q/${slug}`;

  return (
    <div className="grid gap-5">
      {/* Toolbar */}
      <div className="grid gap-3">
        <div role="group" aria-labelledby={`${ids}-show`} className="scroll-row flex items-center gap-2 py-1 sm:flex-wrap">
          <span id={`${ids}-show`} className="sr-only">
            {t.board.filterLabel}
          </span>
          {boardFilters.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={query.filter === f}
              onClick={() => update({ filter: f })}
              className="min-h-10 shrink-0 rounded-full border border-line px-4 py-1.5 text-body-sm font-semibold text-ink-2 transition-colors duration-[var(--cn-duration-fast)] hover:bg-sunken aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper"
            >
              {t.board.filters[f]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          {!fixedTopic ? (
            <div role="group" aria-labelledby={`${ids}-topic`} className="scroll-row flex w-full min-w-0 items-center gap-2 py-1 sm:w-auto sm:flex-wrap">
              <span id={`${ids}-topic`} className="shrink-0 text-caption font-semibold uppercase tracking-wide text-ink-2">
                {t.board.topicLabel}
              </span>
              {/* Only topics with questions on the board, so a chip never leads to an empty list (13 topics, 2026-12-23). */}
              {(["all", ...categories.filter((c) => c === query.topic || rows.some((r) => r.category === c))] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={query.topic === c}
                  onClick={() => update({ topic: c })}
                  className="min-h-8 shrink-0 rounded-full bg-sunken px-3 py-1 text-caption font-semibold text-ink-2 transition-colors duration-[var(--cn-duration-fast)] hover:text-ink aria-pressed:bg-side-a-soft aria-pressed:text-side-a-text"
                >
                  {c === "all" ? t.board.allTopics : t.board.categories[c]}
                </button>
              ))}
            </div>
          ) : (
            <span />
          )}
          <label className="flex items-center gap-2 text-body-sm text-ink-2">
            {t.browse.sortLabel}
            <select
              value={query.sort}
              onChange={(e) => update({ sort: e.target.value as BoardQuery["sort"] })}
              className="min-h-10 rounded-control border border-control bg-surface px-3 py-1.5 text-body-sm font-semibold text-ink"
            >
              {boardSorts.map((s) => (
                <option key={s} value={s}>
                  {t.browse.sorts[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="m-0 text-caption text-ink-2" aria-live="polite">
          {count}
        </p>
      </div>

      {shown.length === 0 ? (
        query.filter === "mine" ? (
          <EmptyState
            title={t.board.emptyMineTitle}
            body={t.board.emptyMineBody}
            action={
              <Link href={todayHref} className="rounded-full bg-ink px-4 py-2 text-body-sm font-bold text-paper hover:opacity-90 press">
                {t.board.emptyMineAction}
              </Link>
            }
          />
        ) : (
          <EmptyState
            title={query.filter === "trending" || query.filter === "breaking" || query.filter === "new" ? t.board.emptyFilter[query.filter] : t.board.emptyTitle}
            body={t.board.emptyBody}
            action={
              <button type="button" onClick={() => update({ filter: "all", topic: "all" })} className="rounded-full bg-ink px-4 py-2 text-body-sm font-bold text-paper hover:opacity-90 press">
                {t.board.emptyAction}
              </button>
            }
          />
        )
      ) : (
        <div ref={listRef} className="grid gap-6">
          {/* Desktop and tablet: a real table, scannable by column. */}
          <div className="hidden rounded-card border border-line bg-surface px-5 shadow-card md:block">
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t.browse.tableCaption}</caption>
              <thead>
                <tr className="border-b border-line text-caption uppercase tracking-wide text-ink-2">
                  <th scope="col" className="py-3 pl-0 pr-4 font-semibold">{t.board.columns.question}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t.board.columns.canada}</th>
                  <th scope="col" className="px-4 py-3 font-semibold">{t.board.columns.change}</th>
                  <th scope="col" className="hidden px-4 py-3 text-right font-semibold lg:table-cell">{t.board.columns.forecasters}</th>
                  <th scope="col" className="py-3 pl-4 pr-0 text-right font-semibold">{t.board.columns.closes}</th>
                </tr>
              </thead>
              <tbody>
                {page.visible.map((r, i) => (
                  <tr key={r.slug} data-row={i} className="group relative border-b border-line">
                    <th scope="row" className="max-w-[28rem] py-3 pl-0 pr-4 text-left align-top font-normal">
                      <span className="mb-1 flex flex-wrap items-center gap-2">
                        <StateBadge state={r.state} label={t.states[r.state]} />
                        <HeatTags row={r} t={t.board} />
                        <span className="text-caption text-ink-2">{t.board.categories[r.category]}</span>
                        <DayChange n={r.day} state={r.state} t={t.board} />
                        {!r.scored && <span className="rounded-full bg-side-b-soft px-2 py-0.5 text-caption text-side-b-text">{t.question.poll}</span>}
                        <YourCallBadge slug={r.slug} template={t.question.yourCall} format={locale} />
                      </span>
                      <Link href={href(r.slug)} className="font-display text-body font-bold leading-snug text-balance text-ink after:absolute after:inset-0 hover:underline focus-visible:underline">
                        {r.title[locale]}
                      </Link>
                    </th>
                    <td className="px-4 py-3 align-middle">
                      {r.noCrowd ? (
                        <NewBadge label={t.question.firstCallShort} title={t.question.firstCall} />
                      ) : (
                        <span className="flex items-center gap-3">
                          <span className={`w-14 font-display text-title-sm font-bold tabular ${isOpen(r.state) ? "text-ink" : "text-ink-2"}`}>{pct(r.crowd)}</span>
                          <span className="block h-1.5 w-16 overflow-hidden rounded-full bg-side-b" aria-hidden="true">
                            <span className="block h-full bg-side-a" style={{ width: `${r.crowd}%` }} />
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-middle">
                      {r.noCrowd ? (
                        <span className="text-body-sm text-ink-3" aria-hidden="true">—</span>
                      ) : (
                        <span className="flex items-center gap-3">
                          <Sparkline values={r.spark} className="h-6 w-16" />
                          <span className={`text-body-sm font-semibold tabular ${r.change > 0 ? "text-side-a-text" : r.change < 0 ? "text-side-b-text" : "text-ink-2"}`} aria-label={changeLabel(r.change, t.board)}>
                            {changeText(r.change, t.board)}
                          </span>
                        </span>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-right align-middle text-body-sm text-ink-2 tabular lg:table-cell">{r.noCrowd ? "—" : formatCallCount(r, locale)}</td>
                    <td className="py-3 pl-4 pr-0 text-right align-middle text-body-sm text-ink-2 tabular">{formatShortDate(r.closesAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phones: compact rows, same order of information. */}
          <ul className="m-0 grid list-none rounded-card border border-line bg-surface shadow-card px-4 sm:px-5 md:hidden">
            {page.visible.map((r, i) => (
              <li key={r.slug} data-row={i} className="relative grid gap-2 border-b border-line py-4">
                <span className="flex flex-wrap items-center gap-2">
                  <StateBadge state={r.state} label={t.states[r.state]} />
                  <HeatTags row={r} t={t.board} />
                  <span className="text-caption text-ink-2">{t.board.categories[r.category]}</span>
                  <DayChange n={r.day} state={r.state} t={t.board} />
                  {!r.scored && <span className="rounded-full bg-side-b-soft px-2 py-0.5 text-caption text-side-b-text">{t.question.poll}</span>}
                </span>
                <Link href={href(r.slug)} className="font-display text-body font-bold leading-snug text-balance text-ink after:absolute after:inset-0">
                  {r.title[locale]}
                </Link>
                {r.noCrowd ? (
                  <span className="text-body-sm font-semibold text-ink-2">{t.question.firstCall}</span>
                ) : (
                  <span className="flex items-center justify-between gap-3">
                    <span className="flex items-baseline gap-2">
                      <span className="font-display text-title-sm font-bold tabular">{pct(r.crowd)}</span>
                      <span className={`text-caption font-semibold tabular ${r.change > 0 ? "text-side-a-text" : r.change < 0 ? "text-side-b-text" : "text-ink-2"}`} aria-label={changeLabel(r.change, t.board)}>
                        {changeText(r.change, t.board)}
                      </span>
                    </span>
                    <Sparkline values={r.spark} className="h-6 w-20" />
                  </span>
                )}
                <span className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-2 tabular">
                  <span>
                    {r.noCrowd ? formatShortDate(r.closesAt, locale) : `${formatCallCount(r, locale)} · ${formatShortDate(r.closesAt, locale)}`}
                  </span>
                  <YourCallBadge slug={r.slug} template={t.question.yourCall} format={locale} />
                </span>
              </li>
            ))}
          </ul>

          {page.hidden > 0 && (
            <div className="grid justify-items-center gap-2">
              <button
                type="button"
                onClick={showMore}
                className="min-h-11 w-full rounded-full border border-ink px-5 py-2.5 text-body-sm font-bold text-ink transition-colors duration-[var(--cn-duration-fast)] hover:bg-ink hover:text-paper sm:w-auto sm:min-w-64"
              >
                {page.next === 1 ? t.board.showMoreOne : fill(t.board.showMore, { n: formatCount(page.next, locale) })}
              </button>
              <p className="m-0 text-caption text-ink-2 tabular">{count}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** "Breaking" (about six hours after a big story lands) and "Trending" (a few hours, or while calls pour in). Text carries the meaning. */
export function HeatTags({ row, t }: { row: Pick<BoardRow, "breaking" | "trending" | "state">; t: Pick<Dictionary["board"], "breaking" | "trending"> }) {
  if (!isOpen(row.state)) return null;
  return (
    <>
      {row.breaking && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2 py-0.5 text-caption font-semibold text-paper">
          <span className="size-1.5 rounded-full bg-canada" aria-hidden="true" />
          {t.breaking}
        </span>
      )}
      {row.trending && !row.breaking && <span className="rounded-full border border-line px-2 py-0.5 text-caption font-semibold text-ink">{t.trending}</span>}
    </>
  );
}

/** "Up 7 pts since yesterday" on an open question that moved. Colour follows the side it moved toward; the words carry it. */
export function DayChange({ n, state, t }: { n: number; state: BoardRow["state"]; t: Pick<Dictionary["board"], "dayUp" | "dayUpOne" | "dayDown" | "dayDownOne"> }) {
  const text = isOpen(state) ? dayText(n, t) : null;
  if (!text) return null;
  return <span className={`text-caption font-semibold tabular ${n > 0 ? "text-side-a-text" : "text-side-b-text"}`}>{text}</span>;
}

/** The crowd cell before real calls exist: a quiet "New" tag, with the full invitation for hover and screen readers. */
function NewBadge({ label, title }: { label: string; title: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-line-strong px-2 py-0.5 text-caption font-semibold text-ink-2" title={title}>
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">{title}</span>
    </span>
  );
}
