"use client";

import dynamic from "next/dynamic";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { LinkedText } from "@/components/linked-text";
import { ShareBar } from "@/components/share-bar";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { track } from "@/lib/analytics";
import { setBotWidgetStrings } from "@/lib/bot-check-client";
import { crowdLeansOtherWay, crowdOnSide, fromProbability, SURE_DEFAULT, SURE_MAX, SURE_MIN, sureGap, toProbability, type Side } from "@/lib/call-side";
import { isBotCheckFailed, isOutsideCanada, isTermsOutdated, isVpnRefused, readCall, saveCall, subscribeOutsideCanada } from "@/lib/calls-store";
import { formatBrier, formatCallCount, formatPercent, formatVoters } from "@/lib/format";
import { PROFILE_STORAGE_KEY } from "@/lib/onboarding";
import { MIN_CROWD } from "@/lib/live-crowd";
import { hasStarted, provinces, type Province, type QuestionOutcome, type QuestionState } from "@/lib/question";
import { parseRegionCount, regionCallsLine, regionCountUrl } from "@/lib/region-calls";
import { brierScore, gapToCrowd, versusCrowd } from "@/lib/scoring";
import type { ShareLinks } from "@/lib/social";
import { accountsEnabled } from "@/lib/supabase/env";
import { welcomeHref } from "@/lib/return-path";
import { fill } from "@/lib/text";
// The rolling digits load only once the slider shows (after Yes or No), so the question page's first load stays in budget.
const FlowPercent = dynamic(() => import("./flow-percent").then((m) => m.FlowPercent), { ssr: false, loading: () => null });

type Props = {
  slug: string;
  crowd: number;
  locale: Locale;
  t: Dictionary["call"];
  canadaSays: string;
  /** The two answers, in the page's language: "Yes" and "No". */
  sides: Record<Side, string>;
  /** How many calls the crowd number is built from. */
  calls: number;
  /** A live crowd under 50 calls: the count reads "<50" instead of a number (see `publishedCallCount`). */
  fewCalls?: true;
  /** When calls close, already worded and formatted for the locale, e.g. "Closes Dec. 9". */
  closes?: string;
  /** False where the page shows no crowd number: the answer bars then carry no percentages. */
  crowdShown?: boolean;
  state?: QuestionState;
  /** Sports: when the game starts. The page may have been rendered earlier, so the panel stops offering a call at this time on its own. */
  startsAt?: string;
  scored?: boolean;
  outcome?: QuestionOutcome;
  /** Already formatted for the locale, e.g. "October 21, 2026". */
  closedOn?: string;
  /** This question's region numbers. With the region from onboarding, your own region shows beside Canada. */
  regions?: { values: Record<Province, number>; hidden?: readonly Province[]; names: Record<Province, string>; live?: boolean };
  /** Set on a resolved question: what "Share your call" posts if this browser's call was on the right side. */
  calledItShare?: CalledItShare;
  /** LEX's guest line (2026-12-19) under the save button, for people who aren't signed in. */
  legal?: Pick<Dictionary["legal"], "guestNote" | "termsLink" | "disclaimerLink">;
  /**
   * On a card (front page, Today): no box of its own, no visible title or hint, and it opens with the tapped side
   * already chosen and the slider focused. Everything else (saving, scoring, the notes and messages) is the same.
   */
  inline?: boolean;
  /** On the question page: under a thin rule like the rest of the newsroom look, not on a raised card. */
  flat?: boolean;
  /** The side tapped on the card. */
  initialSide?: Side;
};

/** The called-it page address (question and side only), the post line already filled, and the plain share links. */
export type CalledItShare = { t: Dictionary["share"]; text: string; url: string; links: ShareLinks };

/** The region chosen at onboarding, if this browser has one. */
function myRegion(): Province | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    const region = raw ? (JSON.parse(raw) as { region?: unknown }).region : null;
    return typeof region === "string" && (provinces as readonly string[]).includes(region) ? (region as Province) : null;
  } catch {
    return null;
  }
}

/** Each side's colours, written out in full so Tailwind sees every class. Teal is yes, violet is no. */
const tone = {
  yes: {
    text: "text-side-a-text",
    soft: "bg-side-a-soft",
    fill: "bg-side-a",
    accent: "accent-[var(--cn-side-a)]",
    choice: "bg-side-a-soft text-side-a-text hover:border-side-a aria-pressed:border-side-a",
  },
  no: {
    text: "text-side-b-text",
    soft: "bg-side-b-soft",
    fill: "bg-side-b",
    accent: "accent-[var(--cn-side-b)]",
    choice: "bg-side-b-soft text-side-b-text hover:border-side-b aria-pressed:border-side-b",
  },
} as const satisfies Record<Side, Record<string, string>>;

const sideOrder = ["yes", "no"] as const;

/** Asked once per page load, and only after a call is saved: is this visitor signed in? null when the answer isn't known. */
let accountCheck: Promise<boolean | null> | null = null;
function signedInOnce(): Promise<boolean | null> {
  accountCheck ??= fetch("/api/session", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<{ signedIn?: unknown } | null>) : null))
    .then((body) => (typeof body?.signedIn === "boolean" ? body.signedIn : null))
    .catch(() => null);
  return accountCheck;
}

/**
 * The one action on a question page, asked the way a poll asks it: tap Yes or No, say how sure you are, save.
 * After saving, the same panel shows where Canada stands as two answer bars. The stored call is still a 1–99
 * probability of yes (see src/lib/call-side.ts).
 * Once a question closes, the panel shows your call and, after the result, "Called it!" or "Not this time."
 * A cancelled question shows neither and no score: nobody is scored on a game that was not played.
 */
export function CallPanel({ slug, crowd, locale, t, canadaSays, sides, calls, fewCalls, closes = "", crowdShown = true, state = "open", startsAt, scored = true, outcome, closedOn = "", regions, calledItShare, legal, inline = false, initialSide, flat = false }: Props) {
  const [side, setSide] = useState<Side | null>(initialSide ?? null);
  // A Yes or No tapped on the front page arrives as ?call=yes|no: start with that side chosen (still saved only on "Save").
  useEffect(() => {
    if (inline) return;
    const want = new URLSearchParams(window.location.search).get("call");
    if (want === "yes" || want === "no") setSide((s) => s ?? want);
  }, [inline]);
  const [sure, setSure] = useState<number>(SURE_DEFAULT);
  // Fetch the rolling-digits code once the page is idle, so it is ready before the slider first shows.
  useEffect(() => {
    void import("./flow-percent");
  }, []);
  const [saved, setSaved] = useState(false);
  const [stored, setStored] = useState<number | null>(null);
  const [region, setRegion] = useState<Province | null>(null);
  const [regionCount, setRegionCount] = useState<number | undefined>(undefined);
  // null until the answer is known. A call is only scored on a record once it is saved to an account (LEX).
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const outside = useSyncExternalStore(subscribeOutsideCanada, isOutsideCanada, () => false);
  const botFailed = useSyncExternalStore(subscribeOutsideCanada, isBotCheckFailed, () => false);
  const vpn = useSyncExternalStore(subscribeOutsideCanada, isVpnRefused, () => false);
  const termsOld = useSyncExternalStore(subscribeOutsideCanada, isTermsOutdated, () => false);
  const id = useId();
  // The nudge brings people back here after signing up (checked with returnPath: a plain path only).
  const pathname = usePathname();
  const sliderRef = useRef<HTMLInputElement>(null);
  // After saving, focus moves to the saved line, so a keyboard or screen-reader user hears the call is final.
  const savedRef = useRef<HTMLParagraphElement>(null);
  // Where keyboard focus goes after a step changes, so it never falls back to the top of the page.
  const focusNext = useRef<"slider" | "saved" | null>(null);
  const pct = (v: number) => formatPercent(v, locale);
  const [started, setStarted] = useState(false);
  const accepting = (state === "open" || state === "closingSoon") && !started;
  // Pre-game only (LEX): once the game starts, the panel shows the closed view even if the page is older than that.
  const shownState: QuestionState = started && (state === "open" || state === "closingSoon") ? "closed" : state;

  useEffect(() => {
    if (!startsAt) return;
    if (hasStarted(startsAt, new Date())) {
      setStarted(true);
      return;
    }
    const ms = Date.parse(startsAt) - Date.now();
    if (ms > 2 ** 31 - 1) return;
    const timer = window.setTimeout(() => setStarted(true), ms);
    return () => window.clearTimeout(timer);
  }, [startsAt]);

  useEffect(() => {
    setRegion(myRegion());
  }, []);

  // Only the visitor's own region's count is fetched, so the page never carries every region's count.
  const askCount = saved && region !== null && regions?.live === true && !regions.hidden?.includes(region);
  useEffect(() => {
    if (!askCount || region === null) return;
    let live = true;
    fetch(regionCountUrl(slug, region))
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (live) setRegionCount(parseRegionCount(body));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [askCount, slug, region]);

  useEffect(() => {
    setBotWidgetStrings(locale, t.botWidget);
  }, [locale, t.botWidget]);

  useEffect(() => {
    const existing = readCall(slug);
    setStored(existing);
    if (existing !== null) {
      const from = fromProbability(existing);
      setSide(from.side);
      setSure(from.sure);
      setSaved(true);
    }
  }, [slug]);

  useEffect(() => {
    if (!accountsEnabled || !saved) return;
    let live = true;
    void signedInOnce().then((answer) => {
      if (live) setSignedIn(answer);
    });
    return () => {
      live = false;
    };
  }, [saved]);

  // Opened from a tap on a card: go straight to "how sure are you?".
  useEffect(() => {
    if (inline && initialSide) sliderRef.current?.focus({ preventScroll: true });
  }, [inline, initialSide]);

  useEffect(() => {
    if (focusNext.current === "slider") sliderRef.current?.focus();
    if (focusNext.current === "saved") savedRef.current?.focus();
    focusNext.current = null;
  }, [saved]);

  if (!accepting) {
    return (
      <section aria-labelledby={`${id}-title`} className={inline ? "grid" : flat ? "border-t-2 border-ink pt-5" : "rounded-card border border-line bg-surface shadow-card p-5"}>
        <h2 id={`${id}-title`} className="m-0 font-display text-title font-extrabold tracking-tight">
          {t.closedTitle}
        </h2>
        <p className="mt-1 text-body-sm text-ink-2">{fill(t.closedBody, { date: closedOn })}</p>
        <ClosedResult stored={stored} crowd={crowd} crowdShown={crowdShown} state={shownState} outcome={outcome} scored={scored} t={t} canadaSays={canadaSays} pct={pct} locale={locale} calledItShare={calledItShare} />
      </section>
    );
  }

  // A call is final (zack, 2026-12-24): there is no way back to the slider once it is saved, here, on the server or
  // in the database. A second save (another tab got there first) shows the call already kept.
  function save(chosen: Side) {
    const value = toProbability(chosen, sure);
    if (saveCall(slug, value)) {
      track("call_made", { locale, slug, value, gapToCrowd: gapToCrowd(value, crowd), scored });
      setStored(value);
    } else {
      const kept = readCall(slug);
      if (kept !== null) {
        const from = fromProbability(kept);
        setSide(from.side);
        setSure(from.sure);
        setStored(kept);
      }
    }
    focusNext.current = "saved";
    setSaved(true);
  }

  // Before a call: "22,980 voters · Closes Dec. 9", and "0 voters" on a new question (zack, 2026-12-24: always there).
  // Under the results (LEX): "Average of 22,980 calls · Closes Dec. 9", because Canada's number is the average of the
  // calls, not a count of votes. Under MIN_CROWD calls there is no average yet, so the results keep the voter count.
  const count = formatCallCount({ forecasters: calls, fewCalls }, locale);
  const voters = formatVoters({ forecasters: calls, fewCalls }, locale, t);
  const meta = [saved && crowdShown ? fill(t.averageOf, { n: count }) : voters, closes].filter(Boolean);
  // Each part stays on one line with its dot, so a narrow panel breaks between parts and never inside "Closes Apr 15, 7:00 p.m. ET".
  const metaLine = meta.map((part, i) => (
    <Fragment key={part}>
      <span className="whitespace-nowrap">{i < meta.length - 1 ? `${part}\u00A0·` : part}</span>{" "}
    </Fragment>
  ));
  // Your region's number shows once you've saved a call, so it informs the result, not the call itself.
  const regionValue = saved && region !== null && regions && !regions.hidden?.includes(region) ? regions.values[region] : null;
  // The count shows only at or above the privacy floor; below it (or with no count yet) the row keeps its countless wording.
  const regionLine = region !== null && regions ? regionCallsLine(t, regions.names[region], regionCount, locale) : null;

  return (
    <section aria-labelledby={`${id}-title`} className={inline ? "grid" : flat ? "border-t-2 border-ink pt-5" : "rounded-card border border-line bg-surface shadow-card p-5"}>
      {inline ? (
        <p id={`${id}-title`} className="sr-only">
          {t.title}
        </p>
      ) : (
        <h2 id={`${id}-title`} className="m-0 font-display text-title font-extrabold tracking-tight">
          {t.title}
        </h2>
      )}

      {saved && side !== null && inline ? (
        // On a card, the saved call is one line marked Final, then one line for Canada's number (coordinator,
        // 2026-12-23: no clutter). The question page keeps the full result.
        <div className="grid gap-2">
          <p ref={savedRef} tabIndex={-1} role="status" className={`m-0 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-control px-3 py-2 text-body-sm outline-none ${tone[side].soft}`}>
            <strong className={tone[side].text}>{fill(t.inlineSaved, { side: sides[side], value: pct(sure) })}</strong>
            <span className="text-caption font-semibold text-ink-2">{t.inlineFinal}</span>
          </p>
          <p className="m-0 text-body-sm text-ink-2 tabular">
            {`${fill(t.inlineCrowd, { label: canadaSays, yes: pct(crowd) })} · ${voters}`}
          </p>
          {signedIn === false && (
            <p className="m-0 text-caption text-ink-2">
              {t.nudge.before}{" "}
              <Link href={welcomeHref(locale, pathname)} className="font-semibold text-link underline underline-offset-2">
                {t.nudge.link}
              </Link>{" "}
              {t.nudge.after}
            </p>
          )}
        </div>
      ) : saved && side !== null ? (
        <div className="mt-4 grid gap-3">
          {/* On the question page the crowd's number, bar and voters sit just above, so the panel doesn't say them twice (zack, 2026-12-24). */}
          {!flat && <ResultBars crowd={crowd} chosen={side} sides={sides} summary={`${crowdShown ? fill(t.resultsCrowd, { label: canadaSays, yes: pct(crowd), n: count }) : `${fill(t.inlineCrowd, { label: canadaSays, yes: pct(crowd) })} · ${voters}.`} ${fill(t.resultsYou, { side: sides[side] })}`} pct={pct} />}
          {!flat && <p className="m-0 text-caption text-ink-2 tabular">
            <span className="whitespace-nowrap font-bold text-canada">{canadaSays}</span>
            {meta.length > 0 ? "\u00A0· " : null}
            {metaLine}
          </p>}
          {/* Too few calls for a real average yet: the bars sit at the 50% start, and this says when the number moves. */}
          {!crowdShown && !flat && <p className="m-0 text-body-sm text-ink-2">{fill(t.waitingCrowd, { n: String(MIN_CROWD) })}</p>}
          <p ref={savedRef} tabIndex={-1} role="status" className={`m-0 rounded-control p-3 text-body-sm outline-none ${tone[side].soft}`}>
            <strong>{fill(t.saved, { side: sides[side], value: pct(sure) })}</strong> {t.final}{" "}
            {crowdShown && <>{crowdLeansOtherWay(side, crowd) ? fill(t.otherWay, { yes: pct(crowd) }) : sureGapText(t, sureGap(side, sure, crowd))} </>}
            {/* A call kept only in this browser is not scored on a record, so the line waits for a signed-in answer. */}
            {scored ? (!accountsEnabled || signedIn === true ? t.scoredWhen : null) : t.pollNote}
          </p>
          {signedIn === false && (
            <p className="m-0 text-body-sm text-ink-2">
              {t.nudge.before}{" "}
              <Link href={welcomeHref(locale, pathname)} className="font-semibold text-link underline underline-offset-2">
                {t.nudge.link}
              </Link>{" "}
              {t.nudge.after}
            </p>
          )}
          {regionValue !== null && region !== null && regions ? (
            <p className="m-0 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-body-sm text-ink-2">
              <span>
                {regionLine?.before}
                {regionLine?.n != null && <span className="tabular">{regionLine.n}</span>}
                {regionLine?.after}
              </span>
              <span className="shrink-0 whitespace-nowrap font-display text-title-sm font-bold text-ink tabular">
                {sides.yes} {pct(regionValue)}
              </span>
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <p id={`${id}-hint`} className={inline || flat ? "sr-only" : "mt-1 mb-0 text-body-sm text-ink-2"}>
            {t.hint}
          </p>
          {/* Two big answers of equal weight side by side, like a poll, easy to hit with a thumb. The other side stays one tap away after you choose. */}
          <div role="group" aria-labelledby={`${id}-title`} aria-describedby={`${id}-hint`} className={`grid grid-cols-2 ${inline ? "gap-2" : "mt-4 gap-3"}`}>
            {sideOrder.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={side === s}
                onClick={() => setSide(s)}
                className={`flex w-full items-center justify-center gap-2 rounded-control border-2 border-transparent px-3 py-2 font-display font-extrabold press ${inline ? "min-h-12 text-title-sm" : "min-h-16 text-title"} ${tone[s].choice}`}
              >
                {sides[s]}
                {side === s && <span aria-hidden="true">✓</span>}
              </button>
            ))}
          </div>

          {side === null ? (
            <>
              {!flat && meta.length > 0 && <p className="mt-3 mb-0 text-caption text-ink-2 tabular">{metaLine}</p>}
              {/* The slider shows from the start (zack, 2026-12-23), so the whole call is clear before a tap. It wakes up once Yes or No is chosen. */}
              <label htmlFor={`${id}-slider`} className="mt-5 block text-body font-semibold">
                {t.howSure}
              </label>
              <input
                id={`${id}-slider`}
                type="range"
                min={SURE_MIN}
                max={SURE_MAX}
                value={sure}
                disabled
                aria-describedby={`${id}-first`}
                className="mt-2 h-8 w-full cursor-not-allowed opacity-50"
              />
              <div className="flex justify-between gap-3 text-caption text-ink-2" aria-hidden="true">
                <span>{t.sure.low}</span>
                <span>{t.sure.high}</span>
              </div>
              <p id={`${id}-first`} className="mt-3 mb-0 rounded-control bg-sunken px-4 py-3 text-body-sm text-ink">
                {t.pickFirst}
              </p>
            </>
          ) : (
            <>
              <label htmlFor={`${id}-slider`} className="mt-5 block text-body font-semibold">
                {t.howSure}
              </label>
              <output htmlFor={`${id}-slider`} className={`mt-1 block text-center font-display font-extrabold tabular ${inline ? "text-headline" : "text-display-sm"} ${tone[side].text}`} aria-live="polite">
                {/* The number rolls as the slider moves; the words around it come from the dictionary ("{value} chance").
                    Readers and search get the plain text; the rolling digits are for the eye only. */}
                <span className="sr-only">{fill(t.chance, { value: pct(sure) })}</span>
                <span aria-hidden="true">{t.chance.split("{value}").map((part, i) => (i === 0 ? part : [<FlowPercent key="n" value={sure} locale={locale} />, part]))}</span>
              </output>
              <input
                ref={sliderRef}
                id={`${id}-slider`}
                type="range"
                min={SURE_MIN}
                max={SURE_MAX}
                step={1}
                value={sure}
                aria-valuetext={fill(t.sideChance, { side: sides[side], value: pct(sure) })}
                onChange={(e) => setSure(Number(e.target.value))}
                className={`mt-2 h-8 w-full cursor-pointer ${tone[side].accent}`}
              />
              <div className="flex justify-between gap-3 text-caption text-ink-2" aria-hidden="true">
                <span>{t.sure.low}</span>
                <span>{t.sure.high}</span>
              </div>

              {/* What this call would score either way, so the scoring rule is clear before saving. Scored questions only. */}
              {/* The question page explains the score; on a card it would only puzzle a newcomer. */}
              {scored && !inline && (
                <p className="mt-3 mb-0 text-caption text-ink-2 tabular">
                  {fill(t.ifResult, { yes: formatBrier(brierScore(toProbability(side, sure) / 100, 1), locale), no: formatBrier(brierScore(toProbability(side, sure) / 100, 0), locale) })}
                </p>
              )}

              <button type="button" onClick={() => save(side)} className="mt-4 min-h-12 w-full rounded-full bg-ink px-4 py-3 text-body font-bold text-paper hover:opacity-90 press">
                {t.save}
              </button>
              <p className="mt-2 mb-0 text-center text-caption text-ink-2">{t.finalBefore}</p>
              {legal && signedIn !== true && (
                <p className="mt-2 mb-0 text-caption text-ink-2">
                  <LinkedText
                    text={legal.guestNote}
                    links={{ terms: { href: `/${locale}/terms`, label: legal.termsLink }, disclaimer: { href: `/${locale}/disclaimer`, label: legal.disclaimerLink } }}
                    className="font-semibold text-link underline underline-offset-2"
                  />
                </p>
              )}
            </>
          )}
        </>
      )}
      <p role="status" className="mt-3 mb-0 text-caption text-ink-2 empty:hidden">
        {outside || vpn ? (
          <>
            {outside ? t.outsideCanada : t.vpnRefused}{" "}
            {/* Quebec Law 25 s. 12.1: a decision made automatically from the connection says so, and offers a person. */}
            <LinkedText text={t.autoDecision} links={{ contact: { href: `/${locale}/privacy#contact`, label: t.autoContact } }} className="font-semibold text-link underline underline-offset-2" />
          </>
        ) : botFailed ? (
          t.botCheckFailed
        ) : termsOld ? (
          <>
            {t.termsOutdated.before}{" "}
            <Link href={`/${locale}/terms#accept`} className="font-semibold text-link underline underline-offset-2">
              {t.termsOutdated.link}
            </Link>{" "}
            {t.termsOutdated.after}
          </>
        ) : null}
      </p>
      {!accountsEnabled && <p className="mt-3 mb-0 text-caption text-ink-2">{t.demoNote}</p>}
    </section>
  );
}

function sureGapText(t: Dictionary["call"], gap: number): string {
  if (gap === 0) return t.sameAsCrowd;
  if (Math.abs(gap) === 1) return gap > 0 ? t.moreThanOne : t.lessThanOne;
  return fill(gap > 0 ? t.moreThan : t.lessThan, { n: Math.abs(gap) });
}

/**
 * Where Canada stands, drawn like a poll's results: a soft track, a fill as wide as the answer's share, the answer
 * inside the fill and the percent beside it. A check marks the side you chose. With no crowd number to show
 * (`crowd` is null), the rows stay as plain answers with no percent. The picture is hidden from screen readers,
 * which get `summary` as one sentence instead.
 */
function ResultBars({ crowd, chosen, sides, summary, pct }: { crowd: number | null; chosen: Side; sides: Record<Side, string>; summary: string; pct: (v: number) => string }) {
  // The fills start at their label's width and grow to their share; the duration token is 0 for reduced motion.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div data-testid="result-bars">
      <p className="sr-only">{summary}</p>
      <div className="grid gap-2" aria-hidden="true">
        {sideOrder.map((s) => {
          const share = crowd === null ? null : crowdOnSide(s, crowd);
          return (
            <div key={s} className="flex items-center gap-3">
              <div className={`h-11 min-w-0 flex-1 overflow-hidden rounded-full ${tone[s].soft}`}>
                {/* The fill never gets narrower than its label, so "Yes" at 3% is still readable. */}
                <div
                  className={`flex h-full min-w-24 items-center gap-2 rounded-full pl-4 text-body font-bold transition-[width] duration-[var(--cn-duration-reveal)] ease-[var(--cn-ease-out)] ${share === null ? `w-full ${tone[s].text}` : `${tone[s].fill} text-paper`}`}
                  style={share === null ? undefined : { width: grown ? `${share}%` : undefined }}
                >
                  {sides[s]}
                  {chosen === s && <span>✓</span>}
                </div>
              </div>
              {share !== null && <span className={`w-16 shrink-0 text-right font-display text-title font-bold tabular ${tone[s].text}`}>{pct(share)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ClosedResult({
  stored,
  crowd,
  crowdShown,
  state,
  outcome,
  scored,
  t,
  canadaSays,
  pct,
  locale,
  calledItShare,
}: {
  stored: number | null;
  crowd: number;
  /** False when the question has no real crowd number: Canada's figure reads "—" and there is no crowd score to compare. */
  crowdShown: boolean;
  state: QuestionState;
  outcome?: QuestionOutcome;
  scored: boolean;
  t: Dictionary["call"];
  canadaSays: string;
  pct: (v: number) => string;
  locale: Locale;
  calledItShare?: CalledItShare;
}) {
  // A cancelled question has no answer: no verdict and no score for anyone.
  const resolved = state === "resolved" && (outcome === "yes" || outcome === "no");
  let verdict: string | null = null;
  let hit = false;
  if (resolved && stored !== null) {
    if (stored === 50) verdict = t.tossUp;
    else {
      hit = (stored > 50) === (outcome === "yes");
      verdict = hit ? t.calledIt : t.notThisTime;
    }
  }

  return (
    <div className="mt-4 grid gap-3">
      <dl className="m-0 grid grid-cols-2 gap-3">
        <div className="border-t-2 border-canada pt-2">
          <dt className="text-caption font-bold text-canada">{canadaSays}</dt>
          <dd className="m-0 font-display text-title font-bold tabular">{crowdShown ? pct(crowd) : "—"}</dd>
        </div>
        <div className="border-t-2 border-line pt-2">
          <dt className="text-caption font-bold text-ink-2">{t.you}</dt>
          <dd className="m-0 font-display text-title font-bold tabular">{stored === null ? "—" : pct(stored)}</dd>
        </div>
      </dl>
      <div role="status" className={`rounded-control p-3 text-body-sm ${hit ? "bg-side-a-soft" : "bg-sunken"}`}>
        {verdict && <p className={`m-0 font-display font-bold tracking-tight ${hit ? "text-title text-side-a-text" : "text-title-sm"}`}>{verdict}</p>}
        <p className="m-0">{stored === null ? t.noCall : fill(t.yourCall, { value: pct(stored) })}</p>
        {resolved && stored !== null && scored && (
          <>
            <p className="m-0 mt-1 text-ink-2 tabular">{fill(t.score, { score: formatBrier(brierScore(stored / 100, outcome === "yes" ? 1 : 0), locale) })}</p>
            {crowdShown && <p className="m-0 mt-1 text-ink-2 tabular">
              {fill(t.vsCrowd[versusCrowd(stored, crowd, outcome === "yes" ? 1 : 0)], { crowd: formatBrier(brierScore(crowd / 100, outcome === "yes" ? 1 : 0), locale) })}
            </p>}
          </>
        )}
        {state === "closed" && stored !== null && <p className="m-0 mt-1 text-ink-2">{t.waiting}</p>}
        {state === "disputed" && <p className="m-0 mt-1 text-ink-2">{t.disputed}</p>}
        {state === "cancelled" && <p className="m-0 mt-1 text-ink-2">{t.cancelled}</p>}
      </div>
      {/* "Share your call", only beside a "Called it!": the link names the question and the side that happened, never the person or their number. */}
      {hit && calledItShare && <ShareBar t={calledItShare.t} title={calledItShare.t.calledItTitle} text={calledItShare.text} url={calledItShare.url} links={calledItShare.links} />}
    </div>
  );
}
