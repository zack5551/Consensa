/*
 * Screen: Today's five.
 * One message: five questions Canada is calling today, and where the crowd stands on each.
 * One action: make your call on the next one (the 60-second daily habit).
 * Layout (zack, 2026-12-23): the five flip by, one at a time, in the front page's look (picture, news headline,
 * arrows, dots, swipe; "1 of 5" by the topic). Beside them on a computer (under them on a phone), a news-style column
 * of short headlines: "Closing soon", topped up with other open questions. Then medium cards with Yes and No on each,
 * one question from every topic. The "Open for calls" list went: the flip-through already holds all five (zack, 2026-12-23).
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerCard } from "@/components/answer-card";
import { InlineCall } from "@/components/inline-call";
import { inlineCallCopy, inlineCallQuestion } from "@/components/inline-call-props";
import { FlipRow } from "@/components/flip-row";
import { FrontPhoto } from "@/components/front-photo";
import { CardMeta } from "@/components/card-meta";
import { photoFor } from "@/content/photos";
import { ProvinceSplit } from "@/components/province-split";
import { Icon } from "@/components/shell/icons";
import { YourCallBadge } from "@/components/your-call-badge";
import { ScreenView } from "@/components/screen-view";
import { TodayProgress } from "@/components/today-progress";
import { TodayShare } from "@/components/today-share";
import { siteUrl } from "@/lib/site-url";
import { todaysFive } from "@/content/sample-questions";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { NumbersAsOf } from "@/components/day-move";
import { CallSheetAuto } from "@/components/call-sheet";
import { callSheetProps } from "@/components/call-sheet-props";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatDayHeading, formatEasternTime, formatPercent, formatShortDate } from "@/lib/format";
import { callsCloseAt, cardTitle, keepUnits, categories, crowdNow, hasCrowd, isOpen, questionState } from "@/lib/question";
import { provinceSummary } from "@/lib/province-summary";
import { fill } from "@/lib/text";

/** "vendredi 6 novembre" → "Vendredi 6 novembre" (CSS capitalize would also capitalize the month). */
function capitalizeFirst(s: string): string {
  return s.charAt(0).toLocaleUpperCase() + s.slice(1);
}

/** Headlines in the side column: enough to fill it beside the big question on a computer. */
const SIDE_ITEMS = 6;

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
  if (five.length === 0) notFound();
  // The side column (zack, 2026-12-23): six short headlines beside the big question. First what closes within a week,
  // soonest first; if fewer than six do, the most-called other open questions fill it under their own heading. Then
  // the medium cards below: the most-called question in three topics. No question shows twice on the page.
  const now = siteNow();
  const inFive = new Set(five.map((q) => q.slug));
  const others = (await siteQuestions()).filter((q) => !inFive.has(q.slug) && isOpen(questionState(q, now)));
  const weekOut = now.getTime() + 7 * 24 * 60 * 60 * 1000;
  const closing = others
    .filter((q) => Date.parse(callsCloseAt(q)) <= weekOut)
    .sort((a, b) => Date.parse(callsCloseAt(a)) - Date.parse(callsCloseAt(b)))
    .slice(0, SIDE_ITEMS);
  const inClosing = new Set(closing.map((q) => q.slug));
  const moreOpen = others
    .filter((q) => !inClosing.has(q.slug))
    .sort((a, b) => b.forecasters - a.forecasters)
    .slice(0, SIDE_ITEMS - closing.length);
  const shown = new Set([...inClosing, ...moreOpen.map((q) => q.slug)]);
  const byTopic = await withLiveCrowd(
    categories.flatMap((c) => {
      const pick = others.filter((q) => q.category === c && !shown.has(q.slug)).sort((a, b) => b.forecasters - a.forecasters)[0];
      return pick ? [pick] : [];
    }).slice(0, 3),
  );
  const pct = (v: number) => formatPercent(v, locale);
  const href = (slug: string) => `/${locale}/q/${slug}`;

  const kicker = "m-0 text-caption font-bold uppercase tracking-widest";
  const copy = inlineCallCopy(t);

  return (
    <div className="grid gap-10 sm:gap-12">
      <ScreenView locale={locale} screen="today" />

      {/* The call sheet (your results and weekly streak) opens by itself at most once a day; it replaced the streak line here. */}
      <CallSheetAuto {...callSheetProps(await siteQuestions(), locale, now)} />

      {/* Masthead: date kicker, display title. */}
      <header className="grid gap-6">
        <div className="grid gap-2">
          <p className={`${kicker} text-ink-2`}>{capitalizeFirst(formatDayHeading(new Date().toISOString(), locale, "America/Toronto"))}</p>
          <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.today.title}</h1>
          <p className="m-0 max-w-prose text-body text-ink-2">{t.today.subtitle}</p>
          <NumbersAsOf label={fill(t.board.asOf, { time: formatEasternTime(siteNow().toISOString(), locale) })} />
        </div>
      </header>

      <TodayProgress slugs={five.map((q) => q.slug)} locale={locale} template={t.today.progress} done={t.today.progressDone} />
      <TodayShare
        questions={five.map((q) => ({ slug: q.slug, crowd: hasCrowd(q) ? crowdNow(q) : null }))}
        date={formatShortDate(siteNow().toISOString(), locale)}
        url={`${siteUrl()}/${locale}/today`}
        t={t.today.shareFive}
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12">
      <div className="grid min-w-0 content-start">
      {/* Today's five, one at a time: the same flip-through as the front page (arrows, dots, swipe), in its look. */}
      <FlipRow variant="lead" pictureAspect="aspect-[16/10] md:aspect-[21/9]" labels={{ label: t.today.title, previous: t.landing.front.previous, next: t.landing.front.next, itemOf: t.landing.front.itemOf }}>
        {five.map((q, i) => {
          const state = questionState(q, now);
          return (
            <article key={q.slug} aria-labelledby={`lead-q-${i}`} className="grid gap-5">
              <FrontPhoto photo={photoFor(q)} locale={locale} category={q.category} aspect="aspect-[16/10] md:aspect-[21/9]" sizes="(min-width: 1024px) 760px, 100vw" priority={i === 0} />
              <div className="grid max-w-3xl min-w-0 content-start gap-4">
                <CardMeta topic={t.board.categories[q.category]} pin={fill(t.landing.front.itemOf, { n: String(i + 1), total: String(five.length) })} closes={`${t.question.closes} ${formatShortDate(callsCloseAt(q), locale)}`} />
                <h2 id={`lead-q-${i}`} className="m-0 font-headline text-headline font-semibold tracking-tight text-balance md:text-display-sm">
                  <Link href={href(q.slug)} className="hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
                </h2>
                {q.headline && <p className="m-0 text-body-lg text-ink-2 text-pretty">{keepUnits(q.question[locale])}</p>}
                {hasCrowd(q) ? (
                  <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(crowdNow(q))}</span>
                    <span className="text-body font-semibold text-ink-2">{t.question.chance} · {t.question.canadaSays}</span>
                  </p>
                ) : (
                  <p className="m-0 text-body font-semibold text-ink">{t.landing.front.noCalls}</p>
                )}
                {hasCrowd(q) && (
                  <ProvinceSplit
                    relative
                    values={q.provinces}
                    title={t.province.title}
                    summary={provinceSummary(q, t.province, pct)}
                    hidden={q.hiddenProvinces}
                    hiddenNote={t.province.hiddenNote}
                    short={t.province.short}
                    names={t.province.names}
                    format={pct}
                  />
                )}
                {isOpen(state) && <InlineCall q={inlineCallQuestion(q, state, locale, t)} copy={copy} locale={locale} size="lg" />}
                <YourCallBadge slug={q.slug} template={t.question.yourCall} format={locale} />
              </div>
            </article>
          );
        })}
      </FlipRow>
      </div>

      {/* The side column (zack, 2026-12-23): news-style headlines beside the big question, divided by hairlines, like the
          front page. On a phone it sits under the question. */}
      <aside className="grid content-start gap-8" aria-label={t.today.sideLabel}>
        {[
          { id: "closing", title: t.today.closingSoonTitle, list: closing },
          { id: "more-open", title: t.today.moreOpenTitle, list: moreOpen },
        ].map(
          (block) =>
            block.list.length > 0 && (
              <section key={block.id} aria-labelledby={`${block.id}-title`} className="border-t-2 border-ink pt-3">
                <h2 id={`${block.id}-title`} className="m-0 font-display text-title-sm font-extrabold">{block.title}</h2>
                <ol className="m-0 list-none p-0">
                  {block.list.map((q, i) => (
                    <li key={q.slug} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2 border-b border-line py-3">
                      <span className="font-display text-title-sm font-extrabold text-canada tabular" aria-hidden="true">{i + 1}</span>
                      <div className="grid gap-1">
                        <CardMeta topic={t.board.categories[q.category]} closes={`${t.question.closes} ${formatShortDate(callsCloseAt(q), locale)}`} />
                        <Link href={href(q.slug)} className="font-headline text-body font-semibold text-ink hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ),
        )}
      </aside>
      </div>

      {/* Medium cards you can answer right here: one question from each of three topics. */}
      {[
        { id: "topics", title: t.today.topicsTitle, list: byTopic },
      ].map(
        (block) =>
          block.list.length > 0 && (
            // News style: the heading sits on a strong rule; the items below are open, divided by hairlines, not boxed.
            <section key={block.id} aria-labelledby={`${block.id}-title`} className="grid gap-4 border-t-2 border-ink pt-3">
              <h2 id={`${block.id}-title`} className="m-0 font-display text-title font-extrabold tracking-tight">
                {block.title}
              </h2>
              <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                {block.list.map((q) => (
                  <AnswerCard key={q.slug} q={q} locale={locale} t={t.question} topic={t.board.categories[q.category]} chance={t.call.chance} call={inlineCallQuestion(q, questionState(q, now), locale, t)} copy={copy} />
                ))}
              </div>
            </section>
          ),
      )}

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
