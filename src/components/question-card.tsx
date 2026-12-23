import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatEasternTime, formatPercent, formatShortDate, formatCallCount } from "@/lib/format";
import { fill } from "@/lib/text";
import { callsCloseAt, cardTitle, crowdNow, hasCrowd, isOpen, scoreBadge, type Question, type QuestionState, isSports } from "@/lib/question";
import { CrowdBar, NoCrowdBar } from "./crowd-bar";
import { StateBadge } from "./state-badge";
import { YourCallBadge } from "./your-call-badge";

type Props = {
  q: Question;
  locale: Locale;
  t: Dictionary["question"];
  states: Dictionary["states"];
  state?: QuestionState;
  href?: string;
  /** The lead card on Today's five gets a bigger title and room for the province split. */
  lead?: boolean;
  /** Show the "Make your call" pill (off when the card carries its own Yes and No). */
  action?: boolean;
  /** A quieter card for grids: no "Open" or "Counts toward your record" labels, no invitation line, no "New" footer. */
  compact?: boolean;
  children?: React.ReactNode;
};

/** A board card: question, live split, forecaster count, one action. The whole card is one link target. */
export function QuestionCard({ q, locale, t, states, state = "open", href, lead = false, action: showAction = true, compact = false, children }: Props) {
  const yes = crowdNow(q);
  const open = isOpen(state);
  const action = open ? t.makeYourCall : t.seeResult;
  const Title = "h3";

  return (
    <article className={`relative grid gap-3 rounded-card border border-line bg-surface p-4 shadow-card ${href ? "transition-shadow duration-[var(--cn-duration-fast)] hover:border-line-strong" : ""} ${lead ? "sm:p-6" : ""} ${compact ? "h-full grid-rows-[auto_1fr]" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-ink-2">
        <span className="flex flex-wrap items-center gap-2">
          {(!compact || state !== "open") && <StateBadge state={state} label={states[state]} />}
          {open && (
            <span className="uppercase tracking-wide">
              {isSports(q.category) ? fill(t.closesTime, { when: formatEasternTime(callsCloseAt(q), locale) }) : `${t.closes} ${formatShortDate(callsCloseAt(q), locale)}`}
            </span>
          )}
        </span>
        {(!compact || scoreBadge(q) === "poll") && (
          <span className={`rounded-full px-2 py-0.5 ${scoreBadge(q) === "poll" ? "bg-side-b-soft text-side-b-text" : "bg-sunken"}`}>{t[scoreBadge(q)]}</span>
        )}
      </div>
      <Title className={`m-0 font-headline font-semibold leading-snug text-balance ${lead ? "text-headline" : "text-title-sm"}`}>
        {href ? (
          <Link href={href} className="after:absolute after:inset-0 after:rounded-card hover:underline focus-visible:underline">
            {cardTitle(q, locale)}
          </Link>
        ) : (
          cardTitle(q, locale)
        )}
      </Title>
      {hasCrowd(q) ? (
        <CrowdBar yes={yes} yesLabel={`${t.yes} ${formatPercent(yes, locale)}`} noLabel={`${t.no} ${formatPercent(100 - yes, locale)}`} />
      ) : compact ? null : (
        <NoCrowdBar label={open ? t.firstCall : t.noCrowd} />
      )}
      {children}
      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm text-ink-2 empty:hidden">
          {hasCrowd(q) && <span className="tabular">{`${formatCallCount(q, locale)} ${t.forecasters}`}</span>}
          <YourCallBadge slug={q.slug} template={t.yourCall} format={locale} />
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-body-sm font-semibold text-ink tabular">
          <span className={`size-2 rounded-full ${open ? "bg-canada" : "bg-ink-3"}`} aria-hidden="true" />
          {hasCrowd(q) ? `${formatCallCount(q, locale)} ${t.forecasters}` : t.firstCallShort}
        </span>
        <span className="flex items-center gap-2">
          <YourCallBadge slug={q.slug} template={t.yourCall} format={locale} />
          {showAction && (
            <span className={`rounded-full px-3 py-2 text-body-sm font-bold ${open ? "bg-ink text-paper" : "border border-line text-ink"}`} aria-hidden="true">
              {action}
            </span>
          )}
        </span>
      </div>
      )}
    </article>
  );
}
