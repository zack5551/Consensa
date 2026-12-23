"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries/en";
import type { Locale } from "@/i18n/config";
import { Icon } from "@/components/shell/icons";
import { readAllCalls, readRecentWeeks, readWeekStreak } from "@/lib/calls-store";
import { bestCall, boxes, inRange, ranges, shouldOpen, sideOf, tally, type Range } from "@/lib/call-sheet";
import { newestAnswer, unseenAnswers, withCalls, type AnsweredCall, type AnsweredQuestion } from "@/lib/come-back";
import { torontoDay } from "@/lib/day-streak";
import { formatPercent } from "@/lib/format";
import { fill } from "@/lib/text";

export type SheetQuestion = AnsweredQuestion & { question: string; href: string };
type SheetCall = AnsweredCall<SheetQuestion>;

export type CallSheetProps = {
  /** Every answered question, with its text and link in this language. The person's calls are added in the browser. */
  items: readonly SheetQuestion[];
  /** Open scored questions (slug and text), for the first-timer card: which of your calls are waiting. */
  waiting: readonly { slug: string; question: string }[];
  t: Dictionary["callSheet"];
  streak: { many: string; one: string; none: string; hint: string };
  answers: { yes: string; no: string };
  /** "Free · No money · No prizes · 18+" */
  footer: string;
  /** "Tuesday, December 23" in this language. */
  dateLabel: string;
  todayHref: string;
  /** The site's address, for the shared link (the question's own page and its public share card). */
  siteUrl: string;
  locale: Locale;
  /** The server's clock (ISO), so ranges and "since your last visit" match the rest of the page. */
  now: string;
};

/** The newest answer this browser has already shown (shared with the old "Since your last visit" panel, so nothing shows twice). */
const SEEN_KEY = "consensa:results-seen";
/** The Toronto day the card last opened by itself: at most once a day. */
const DAY_KEY = "consensa:call-sheet-day";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the card may open again on the next visit, which is harmless */
  }
}

type Sheet = { calls: SheetCall[]; unseen: SheetCall[]; waiting: string[]; streak: number; weeks: boolean[] };

function readSheet(items: readonly SheetQuestion[], waiting: CallSheetProps["waiting"], now: Date): Sheet {
  const calls = withCalls(items, readAllCalls(items.map((i) => i.slug)));
  const mine = readAllCalls(waiting.map((w) => w.slug));
  return {
    calls,
    unseen: unseenAnswers(calls, read(SEEN_KEY), now),
    waiting: waiting.filter((w) => mine[w.slug] !== undefined).map((w) => w.question),
    streak: readWeekStreak(),
    weeks: readRecentWeeks(6),
  };
}

function markSeen(calls: readonly SheetCall[]): void {
  const newest = newestAnswer(calls);
  if (newest !== null && newest > (read(SEEN_KEY) ?? "")) write(SEEN_KEY, newest);
}

/**
 * The call sheet, opening by itself: the first visit of the day after one of your calls got its official answer.
 * It replaces the old "Since your last visit" panel and the streak line on Today (zack, 2026-12-23: no clutter).
 * Closing it (×, Escape, a tap outside) keeps it closed until something new comes in on another day.
 */
export function CallSheetAuto(props: CallSheetProps) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const decided = useRef(false);

  useEffect(() => {
    // Once per mount, even when React runs effects twice in development.
    if (decided.current) return;
    decided.current = true;
    const s = readSheet(props.items, props.waiting, new Date(props.now));
    const today = torontoDay();
    if (!shouldOpen(read(DAY_KEY), today, s.unseen.length > 0)) return;
    write(DAY_KEY, today);
    markSeen(s.calls);
    setSheet(s);
  }, [props.items, props.waiting, props.now]);

  return sheet && <CallSheetDialog {...props} sheet={sheet} onClose={() => setSheet(null)} />;
}

/** "Open my call sheet" on My record: the same card, any time. */
export function CallSheetButton(props: CallSheetProps) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const open = () => {
    const s = readSheet(props.items, props.waiting, new Date(props.now));
    markSeen(s.calls);
    setSheet(s);
  };
  return (
    <>
      <button type="button" onClick={open} className="press inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-4 py-2 text-body-sm font-bold text-ink hover:bg-sunken">
        {props.t.open}
      </button>
      {sheet && <CallSheetDialog {...props} sheet={sheet} onClose={() => setSheet(null)} />}
    </>
  );
}

function CallSheetDialog({ t, streak, answers, footer, dateLabel, todayHref, siteUrl, locale, now, sheet, onClose }: CallSheetProps & { sheet: Sheet; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [range, setRange] = useState<Range>("month");
  const row = boxes(sheet.unseen, sheet.calls);
  const best = bestCall(row.items) ?? bestCall(sheet.calls);
  const [picked, setPicked] = useState(() => {
    const i = best ? row.items.findIndex((c) => c.slug === best.slug) : -1;
    return i >= 0 ? i : row.items.length - 1;
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const close = () => ref.current?.close();
  const pct = (v: number) => formatPercent(v, locale);
  const sideLabel = (side: "yes" | "no") => (side === "yes" ? answers.yes : answers.no);
  const said = (c: SheetCall) => {
    const s = sideOf(c.you);
    return fill(t.youSaid, { p: pct(s.percent), side: sideLabel(s.side) });
  };
  const score = tally(inRange(sheet.calls, range, new Date(now)));
  const first = sheet.calls.length === 0;
  const shown = row.items[picked] ?? null;

  const share = async () => {
    const lines = [fill(t.shareText, { range: t.ranges[range], right: score.right, n: score.n })];
    if (sheet.streak > 0) lines.push(sheet.streak === 1 ? streak.one : fill(streak.many, { n: sheet.streak }));
    if (best) {
      const s = sideOf(best.you);
      lines.push(fill(t.shareBest, { question: best.question, p: pct(s.percent), side: sideLabel(s.side) }));
    }
    const text = lines.join("\n");
    // The link opens the question with its public share card: the same picture for everyone, nothing personal in it.
    const url = `${siteUrl}${best ? best.href : todayHref}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text, url });
        return;
      } catch {
        /* closed or refused: copy instead */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
    } catch {
      /* clipboard blocked */
    }
  };

  const kicker = "m-0 text-caption font-bold uppercase tracking-widest text-ink-2";
  return (
    <dialog
      ref={ref}
      aria-labelledby="call-sheet-title"
      data-testid="call-sheet"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[1.75rem] bg-surface p-0 text-ink shadow-card backdrop:bg-ink/50 sm:m-auto sm:max-w-[30rem] sm:rounded-card"
    >
      <div className="grid gap-5 px-5 pt-3 pb-6 sm:px-8 sm:pt-7">
        <div aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-line-strong sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1">
            {/* Focus starts on the title, so a screen reader hears it first and no button shows a focus ring on open. */}
            <h2 id="call-sheet-title" tabIndex={-1} autoFocus className="m-0 outline-none font-display text-title font-extrabold tracking-tight text-balance">
              {first ? t.titleFirst : t.title}
            </h2>
            <p className="m-0 text-body-sm text-ink-2">{first ? t.firstBody : fill(t.date, { date: dateLabel })}</p>
          </div>
          <button type="button" onClick={close} aria-label={t.close} className="press grid size-11 shrink-0 place-items-center rounded-full bg-sunken text-ink hover:opacity-80">
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {first ? (
          <div className="grid gap-3">
            {sheet.waiting.length > 0 && (
              <>
                <h3 className="m-0 text-body-sm font-bold">{sheet.waiting.length === 1 ? t.waitingOne : fill(t.waitingMany, { n: sheet.waiting.length })}</h3>
                <ul className="m-0 grid list-none border-t border-line p-0">
                  {sheet.waiting.slice(0, 3).map((q) => (
                    <li key={q} className="border-b border-line py-3 text-body-sm">
                      {q}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {sheet.waiting.length === 0 && <p className="m-0 text-body text-ink-2">{t.noCalls}</p>}
          </div>
        ) : (
          <>
            <div role="group" aria-label={t.rangeLabel} className="grid grid-cols-4 gap-1 rounded-full bg-sunken p-1">
              {ranges.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={r === range}
                  onClick={() => setRange(r)}
                  className={`min-h-10 rounded-full px-1 text-body-sm font-semibold ${r === range ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink"}`}
                >
                  {t.ranges[r]}
                </button>
              ))}
            </div>

            <div aria-live="polite" className="flex items-end gap-3.5">
              {score.percent === null ? (
                <p className="m-0 text-body text-ink-2">{t.noneInRange}</p>
              ) : (
                <>
                  <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text tabular">{pct(score.percent)}</span>
                  <span className="grid gap-0.5 pb-1">
                    <span className="text-body font-bold">{t.calledRight}</span>
                    <span className="text-body-sm text-ink-2 tabular">{fill(score.n === 1 ? t.countOne : t.count, { right: score.right, n: score.n })}</span>
                  </span>
                </>
              )}
            </div>

            {row.items.length > 0 && (
              <div className="grid gap-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="m-0 text-body-sm font-bold">{row.sinceLastVisit ? t.sinceLastVisit : t.latest}</h3>
                  <span className="text-caption text-ink-2">{t.tapHint}</span>
                </div>
                <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                  {row.items.map((c, i) => (
                    <li key={c.slug}>
                      <button
                        type="button"
                        data-verdict={c.verdict}
                        aria-pressed={i === picked}
                        aria-label={fill(t.box[c.verdict], { question: c.question })}
                        onClick={() => setPicked(i)}
                        className={`grid size-11 place-items-center rounded-control outline-offset-2 ${i === picked ? "outline-3 outline-ink" : ""} ${c.verdict === "calledIt" ? "bg-side-a text-paper" : "border-2 border-line-strong bg-surface text-ink-2"}`}
                      >
                        {c.verdict === "calledIt" ? <Icon name="check" className="size-5" strokeWidth={3} /> : c.verdict === "missed" ? <Icon name="close" className="size-4" strokeWidth={2.6} /> : <span aria-hidden="true" className="h-0.5 w-3 rounded-full bg-current" />}
                      </button>
                    </li>
                  ))}
                </ul>
                {shown && (
                  <div className="grid gap-1.5 rounded-card bg-sunken px-4 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className={kicker}>{best && shown.slug === best.slug ? t.bestCall : t.yourCall}</span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-caption font-bold ${shown.verdict === "calledIt" ? "bg-side-a-soft text-side-a-text" : "bg-surface text-ink-2"}`}>{t.verdict[shown.verdict]}</span>
                    </div>
                    <Link href={shown.href} className="text-body font-semibold text-ink hover:underline">
                      {shown.question}
                    </Link>
                    <p className="m-0 text-body-sm text-ink-2 tabular">
                      {said(shown)} · {fill(t.answer, { side: sideLabel(shown.outcome) })}
                    </p>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
          <div className="grid gap-0.5">
            <p className="m-0 text-body font-bold tabular">{sheet.streak === 0 ? streak.none : sheet.streak === 1 ? streak.one : fill(streak.many, { n: sheet.streak })}</p>
            <p className="m-0 text-caption text-ink-2">{streak.hint}</p>
          </div>
          <div aria-hidden="true" className="flex shrink-0 gap-1">
            {sheet.weeks.map((on, i) => (
              <span key={i} className={`h-5 w-2.5 rounded-sm ${on ? "bg-side-a" : "bg-line"}`} />
            ))}
          </div>
        </div>

        <div className="grid gap-2">
          {!first && (
            <button type="button" onClick={share} className="press inline-flex min-h-13 items-center justify-center rounded-full bg-ink px-5 text-body font-bold text-paper hover:opacity-90">
              {t.share}
            </button>
          )}
          <Link
            href={todayHref}
            onClick={close}
            className={
              first
                ? "press inline-flex min-h-13 items-center justify-center rounded-full bg-ink px-5 text-body font-bold text-paper hover:opacity-90"
                : "inline-flex min-h-11 items-center justify-center text-body font-semibold text-link hover:underline"
            }
          >
            {t.makeCalls}
          </Link>
          <p role="status" className="m-0 text-center text-body-sm text-ink-2">
            {copied ? t.copied : ""}
          </p>
          <p className="m-0 text-center text-caption text-ink-2">{footer}</p>
        </div>
      </div>
    </dialog>
  );
}
