/*
 * Screen: Today's five.
 * One message: five questions Canada is calling today, and where the crowd stands on each.
 * One action: make your call on the next one (the 60-second daily habit).
 * Layout: one lead with a Canada-red rule, then a numbered running order, so the five never read as identical cards.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdSlot } from "@/components/ad-slot";
import { ProvinceSplit } from "@/components/province-split";
import { CrowdBar, NoCrowdBar } from "@/components/crowd-bar";
import { Icon } from "@/components/shell/icons";
import { StateBadge } from "@/components/state-badge";
import { YourCallBadge } from "@/components/your-call-badge";
import { ScreenView } from "@/components/screen-view";
import { TodayProgress } from "@/components/today-progress";
import { TodayShare } from "@/components/today-share";
import { siteUrl } from "@/lib/site-url";
import { todaysFive } from "@/content/sample-questions";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { DayMove, NumbersAsOf } from "@/components/day-move";
import { TodayStreak } from "@/components/today-streak";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatDayHeading, formatEasternTime, formatPercent, formatShortDate, formatCallCount } from "@/lib/format";
import { callsCloseAt, crowdChange, crowdNow, hasCrowd, isOpen, questionState, scoreBadge } from "@/lib/question";
import { provinceSummary } from "@/lib/province-summary";
import { fill } from "@/lib/text";

/** "vendredi 6 novembre" → "Vendredi 6 novembre" (CSS capitalize would also capitalize the month). */
function capitalizeFirst(s: string): string {
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

/** Real crowd numbers refresh every minute (ISR). */
export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return { title: t.today.title, alternates: pageAlternates(locale, "/today") };
}

export default async function TodayPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const five = await withLiveCrowd(todaysFive(siteNow(), await siteQuestions(), await recentCallCounts()));
  const [lead, ...rest] = five;
  if (!lead) notFound();
  const pct = (v: number) => formatPercent(v, locale);
  const href = (slug: string) => `/${locale}/q/${slug}`;

  const kicker = "m-0 text-caption font-bold uppercase tracking-widest";
  const leadYes = crowdNow(lead);
  const leadState = questionState(lead, siteNow());

  return (
    <div className="grid gap-10 sm:gap-12">
      <ScreenView locale={locale} screen="today" />

      {/* Masthead: date kicker, display title, and the streak as a number under a rule (not a tile). */}
      <header className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-10">
        <div className="grid gap-2">
          <p className={`${kicker} text-ink-2`}>{capitalizeFirst(formatDayHeading(new Date().toISOString(), locale, "America/Toronto"))}</p>
          <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.today.title}</h1>
          <p className="m-0 max-w-prose text-body text-ink-2">{t.today.subtitle}</p>
          <NumbersAsOf label={fill(t.board.asOf, { time: formatEasternTime(siteNow().toISOString(), locale) })} />
        </div>
        <TodayStreak many={t.today.streak} one={t.today.streakOne} none={t.today.streakNone} hint={t.today.streakHint} />
      </header>

      <TodayProgress slugs={five.map((q) => q.slug)} locale={locale} template={t.today.progress} done={t.today.progressDone} />
      <TodayShare
        questions={five.map((q) => ({ slug: q.slug, crowd: hasCrowd(q) ? crowdNow(q) : null }))}
        date={formatShortDate(siteNow().toISOString(), locale)}
        url={`${siteUrl()}/${locale}/today`}
        t={t.today.shareFive}
      />

      {/* The lead earns the one strong move: the biggest card, the number at stat size. */}
      <article aria-labelledby="lead-q" className="relative grid gap-6 rounded-card border border-line bg-surface shadow-card p-5 sm:p-8">
        <p className={`${kicker} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
          <span className="text-canada">{t.today.lead}</span>
          {/* On a phone the scored/poll badge takes its own line, so no separator is left hanging at a line end (as on the question page). */}
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold text-ink-2 tabular">
            {leadState === "closingSoon" && <StateBadge state={leadState} label={t.states[leadState]} />}
            <span>
              {t.question.closes} {formatShortDate(callsCloseAt(lead), locale)}
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="basis-full sm:basis-auto">{t.question[scoreBadge(lead)]}</span>
          </span>
        </p>
        <h2 id="lead-q" className="m-0 font-display text-title font-bold text-balance sm:text-headline">
          <Link href={href(lead.slug)} className="after:absolute after:inset-0 after:rounded-card hover:underline focus-visible:underline">
            {lead.question[locale]}
          </Link>
        </h2>
        {hasCrowd(lead) ? (
          <>
            <div className="grid gap-3">
              {/* Label on top, then the number and "chance" on one baseline, all flush left (as on the front page). */}
              <p className="m-0 grid gap-1">
                <span className="text-body-sm font-bold text-canada">{t.question.canadaSays}</span>
                <span className="flex items-baseline gap-2">
                  <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(leadYes)}</span>
                  <span className="text-body text-ink-2">{t.question.chance}</span>
                </span>
              </p>
              <CrowdBar yes={leadYes} yesLabel={`${t.question.yes} ${pct(leadYes)}`} noLabel={`${t.question.no} ${pct(100 - leadYes)}`} />
            </div>
            <ProvinceSplit
              relative
              values={lead.provinces}
              title={t.province.title}
              summary={provinceSummary(lead, t.province, pct)}
              hidden={lead.hiddenProvinces}
              hiddenNote={t.province.hiddenNote}
              short={t.province.short}
              names={t.province.names}
              format={pct}
            />
          </>
        ) : (
          <NoCrowdBar label={t.question.firstCall} />
        )}
        <p className="m-0 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-body-sm text-ink-2">
          <span className="inline-flex items-center gap-2 tabular">
            <span className="size-2 rounded-full bg-canada" aria-hidden="true" />
            {hasCrowd(lead) ? `${formatCallCount(lead, locale)} ${t.question.forecasters}` : t.question.firstCallShort}
          </span>
          {hasCrowd(lead) && <DayMove n={crowdChange(lead, 1)} open={isOpen(leadState)} t={t.board} />}
          <span className="relative z-10 flex items-center gap-3">
            <YourCallBadge slug={lead.slug} template={t.question.yourCall} format={locale} />
            <span className="inline-flex items-center gap-1 font-semibold text-ink" aria-hidden="true">
              {t.question.makeYourCall}
              <Icon name="arrow" className="size-4" />
            </span>
          </span>
        </p>
      </article>

      {/* The other four: a numbered running order under a heavy rule, not four identical cards. */}
      <ol className="m-0 grid list-none rounded-card border border-line bg-surface shadow-card px-4 sm:px-5" aria-label={t.today.title}>
        {rest.flatMap((q, i) => {
          const state = questionState(q, siteNow());
          const yes = crowdNow(q);
          return [
            ...(i === 2
              ? [
                  <li key="ad" className="grid py-6">
                    <AdSlot slot="today-native" locale={locale} t={t.ads} />
                  </li>,
                ]
              : []),
            <li key={q.slug} className="grid border-b border-line">
              <article
                aria-labelledby={`q-${q.slug}`}
                className={`relative grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-x-8 sm:py-6`}
              >
                <span className="font-display text-title font-bold text-ink-3 tabular" aria-hidden="true">
                  {String(i + 2).padStart(2, "0")}
                </span>
                <div className="grid gap-2">
                  <p className={`${kicker} flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2`}>
                    {state === "closingSoon" ? <StateBadge state={state} label={t.states[state]} /> : null}
                    <span className="tabular">
                      {t.question.closes} {formatShortDate(callsCloseAt(q), locale)}
                    </span>
                    {!q.scored && <span className="text-side-b-text">{t.question.poll}</span>}
                  </p>
                  <h3 id={`q-${q.slug}`} className="m-0 font-display text-title-sm font-bold text-balance sm:text-title">
                    <Link href={href(q.slug)} className="after:absolute after:inset-0 hover:underline focus-visible:underline">
                      {q.question[locale]}
                    </Link>
                  </h3>
                  <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-ink-2">
                    {hasCrowd(q) && (
                      <span className="tabular">
                        {formatCallCount(q, locale)} {t.question.forecasters}
                      </span>
                    )}
                    {hasCrowd(q) && <DayMove n={crowdChange(q, 1)} open={isOpen(state)} t={t.board} />}
                    <span className="relative z-10">
                      <YourCallBadge slug={q.slug} template={t.question.yourCall} format={locale} />
                    </span>
                  </p>
                </div>
                {hasCrowd(q) ? (
                  <p className="col-start-2 m-0 flex items-baseline gap-2 sm:col-start-3 sm:grid sm:justify-items-end sm:gap-0 sm:text-right">
                    <span className={`font-display text-headline font-extrabold tabular ${yes < 50 ? "text-side-b-text" : "text-side-a-text"}`}>{pct(yes)}</span>
                    <span className="text-caption text-ink-2">
                      <span className="font-bold text-canada">{t.question.canadaSays}</span> {t.question.chance}
                    </span>
                  </p>
                ) : (
                  <p className="col-start-2 m-0 text-body-sm font-semibold text-ink-2 sm:col-start-3 sm:max-w-[12rem] sm:text-right">{t.question.firstCall}</p>
                )}
              </article>
            </li>,
          ];
        })}
      </ol>

      <div className="grid justify-items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <p className="m-0 text-caption text-ink-2">
          {t.legal.crowdForecast} {t.legal.noValue}
        </p>
        <Link href={`/${locale}/board`} className="inline-flex min-h-11 items-center gap-1 py-2 text-body font-semibold text-ink underline decoration-line-strong underline-offset-8 hover:decoration-ink">
          {t.today.seeBoard}
          <Icon name="arrow" className="size-4" />
        </Link>
      </div>
    </div>
  );
}
