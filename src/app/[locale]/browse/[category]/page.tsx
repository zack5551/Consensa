/*
 * Screen: one topic's page (e.g. /fr/browse/weather), laid out like a newspaper section (zack, 2026-12-23).
 * One message: every open question in this topic, from the biggest down.
 * One action: answer one (Yes or No right on the page).
 * Order: the topic row (this topic picked), the topic's name, then sizes from big to small: one big question that
 * flips (up to three), three medium stories with drawings of their own, then the rest as headlines, one per line,
 * with Yes and No lined up under the third story's column. No boxes but the big one, and no drawing twice on the page.
 * A topic with few questions is topped up with open questions from other topics, so the page never looks empty.
 */
import type { Metadata } from "next";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ScreenView } from "@/components/screen-view";
import { SportsNotice } from "@/components/sports-notice";
import { recentCallCounts } from "@/lib/live";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { isLocale, locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { matchesFilter, toBoardRow, type BoardFilter } from "@/lib/board";
import { formatCount } from "@/lib/format";
import { callsCloseAt, cardTitle, categories, crowdNow, hasCrowd, isOpen, isSports, keepUnits, questionState, type Category, type Question } from "@/lib/question";
import { AnswerCard } from "@/components/answer-card";
import { CardMeta } from "@/components/card-meta";
import { FlipRow } from "@/components/flip-row";
import { FrontPhoto } from "@/components/front-photo";
import { InlineCall } from "@/components/inline-call";
import { inlineCallCopy, inlineCallQuestion } from "@/components/inline-call-props";
import { TopicRow } from "@/components/topic-row";
import { drawingFor } from "@/content/drawings";
import { photoFor } from "@/content/photos";
import { withLiveCrowd } from "@/lib/live";
import { formatPercent, formatShortDate } from "@/lib/format";
import { fill } from "@/lib/text";

/** Open, closed and settled states follow the real clock, so the page is rebuilt every few minutes. */
export const revalidate = 300;

type Params = Promise<{ locale: string; category: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.flatMap((locale) => categories.map((category) => ({ locale, category })));
}

function isCategory(value: string): value is Category {
  return (categories as readonly string[]).includes(value);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, category } = await params;
  if (!isLocale(locale) || !isCategory(category)) return notFoundMetadata(locale);
  const t = getDictionary(locale);
  return {
    title: t.board.categories[category],
    description: t.browse.topics[category],
    alternates: pageAlternates(locale, `/browse/${category}`),
  };
}

/** The big question flips through up to this many; the medium row holds this many stories. */
const LEADS = 3;
const MEDIUM = 3;
/** Below this many open questions, other topics' open questions fill the page. */
const FULL_PAGE = 7;
/** Board views at the end of the topic row, in this order (same as the home page). */
const ROW_EXTRAS = ["closingSoon", "new"] as const satisfies readonly BoardFilter[];

export default async function CategoryPage({ params }: { params: Params }) {
  const { locale: raw, category } = await params;
  if (!isLocale(raw) || !isCategory(category)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const f = t.landing.front;
  const now = siteNow();
  const href = (path: string) => `/${locale}${path}`;
  const closes = (q: Question) => `${t.question.closes} ${formatShortDate(callsCloseAt(q), locale)}`;
  const pct = (v: number) => formatPercent(v, locale);
  const copy = inlineCallCopy(t);
  const call = (q: Question) => inlineCallQuestion(q, questionState(q, now), locale, t);

  const all = await withLiveCrowd(await siteQuestions());
  const recent = await recentCallCounts();
  const rows = all.filter((q) => q.category === category).map((q) => toBoardRow(q, now, recent.get(q.slug) ?? 0));
  const calls = rows.reduce((n, r) => n + r.forecasters, 0);
  const openAll = all.filter((q) => isOpen(questionState(q, now)));
  const byCalls = (a: Question, b: Question) => b.forecasters - a.forecasters || Date.parse(callsCloseAt(a)) - Date.parse(callsCloseAt(b));
  const open = openAll.filter((q) => q.category === category).sort(byCalls);

  // The row: topics with open questions first, then Board views that hold questions.
  const topics = categories.filter((c) => openAll.some((q) => q.category === c));
  const boardRows = all.map((q) => toBoardRow(q, now));
  const rowItems = [
    { href: href("/board"), label: f.top, accent: true },
    ...topics.map((c) => ({ href: href(`/browse/${c}`), label: t.board.categories[c], active: c === category })),
    ...ROW_EXTRAS.filter((show) => boardRows.some((r) => matchesFilter(r, show, new Set()))).map((show) => ({ href: href(`/board?show=${show}`), label: t.board.filters[show] })),
  ];

  // Big to small. With few questions the big one doesn't flip and there may be no medium row.
  const leads = open.slice(0, open.length > LEADS + MEDIUM ? LEADS : 1);
  // Pictures never repeat on the page: a story shows its photo or its own drawing, or the topic artwork if nothing
  // else on the page shows it yet; otherwise it goes without (zack, 2026-12-23).
  const seen = new Set<string>();
  const pictureKey = (q: Question) => photoFor(q)?.id ?? (drawingFor(q.slug) ? `q/${drawingFor(q.slug)}` : `topic/${q.category}`);
  const takePicture = (q: Question) => {
    const key = pictureKey(q);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const leadPictured = new Set(leads.filter(takePicture).map((q) => q.slug));
  const medium: Question[] = [];
  for (const q of open.slice(leads.length)) {
    if (medium.length < MEDIUM && takePicture(q)) medium.push(q);
  }
  const headlines = open.filter((q) => !leads.includes(q) && !medium.includes(q));
  const fill_ = open.length < FULL_PAGE ? openAll.filter((q) => q.category !== category).sort(byCalls).slice(0, FULL_PAGE - open.length) : [];

  // Headline rows share the medium row's three columns, so Yes and No sit exactly under the third story.
  const headlineRows = (list: readonly Question[]) => (
    <ul data-part="headlines" className="m-0 grid list-none p-0">
      {list.map((q) => (
        <li key={q.slug} className="grid gap-3 border-b border-line py-4 sm:grid-cols-3 sm:items-center sm:gap-x-8">
          <div className="grid min-w-0 gap-1 sm:col-span-2">
            <CardMeta topic={t.board.categories[q.category]} closes={closes(q)} />
            <Link href={href(`/q/${q.slug}`)} className="font-headline text-title-sm font-semibold text-ink text-balance hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
            {hasCrowd(q) && <p className="m-0 text-body-sm font-bold text-side-a-text">{fill(t.call.chance, { value: pct(crowdNow(q)) })}</p>}
          </div>
          <InlineCall q={call(q)} copy={copy} locale={locale} yourCall={t.question.yourCall} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <ScreenView locale={locale} screen="browse" />
      <TopicRow label={f.topicsLabel} previous={f.previous} next={f.next} items={rowItems} />
      <header className="grid gap-2">
        <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.board.categories[category]}</h1>
        <p className="m-0 max-w-[60ch] text-body-lg text-ink-2">{t.browse.topics[category]}</p>
        <p className="m-0 flex gap-3 text-caption text-ink-2 tabular">
          <span className="font-semibold text-ink">{open.length === 1 ? t.browse.openCountOne : fill(t.browse.openCount, { n: formatCount(open.length, locale) })}</span>
          <span>{fill(t.browse.calls, { n: formatCount(calls, locale) })}</span>
        </p>
      </header>

      {leads.length > 0 && (
        <FlipRow variant="lead" pictureAspect="h-full" labels={{ label: t.board.categories[category], previous: f.previous, next: f.next, itemOf: f.itemOf }}>
          {leads.map((q, i) => (
            <article key={q.slug} aria-labelledby={`lead-${i}`} className={`grid gap-6 rounded-card border border-line bg-surface p-5 sm:pt-8 lg:items-center ${leadPictured.has(q.slug) ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""} ${leads.length > 1 ? "pb-14 sm:px-16" : "sm:px-8 sm:pb-8"}`}>
              <div className="grid min-w-0 content-start gap-4">
                <CardMeta topic={t.board.categories[q.category]} pin={leads.length > 1 ? fill(f.itemOf, { n: String(i + 1), total: String(leads.length) }) : undefined} closes={closes(q)} />
                <h2 id={`lead-${i}`} className="m-0 font-headline text-headline font-semibold tracking-tight text-balance md:text-display-sm">
                  <Link href={href(`/q/${q.slug}`)} className="hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
                </h2>
                {q.headline && <p className="m-0 text-body text-ink-2 text-pretty">{keepUnits(q.question[locale])}</p>}
                {hasCrowd(q) ? (
                  <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(crowdNow(q))}</span>
                    <span className="text-body font-semibold text-ink-2">{t.question.chance} · {t.question.canadaSays}</span>
                  </p>
                ) : (
                  <p className="m-0 text-body font-semibold text-ink">{f.noCalls}</p>
                )}
                <InlineCall q={call(q)} copy={copy} locale={locale} size="lg" yourCall={t.question.yourCall} />
              </div>
              {leadPictured.has(q.slug) && <FrontPhoto photo={photoFor(q)} drawing={drawingFor(q.slug)} locale={locale} category={q.category} aspect="aspect-[16/10]" sizes="(min-width: 1024px) 420px, 100vw" priority={i === 0} className="hidden sm:block" />}
            </article>
          ))}
        </FlipRow>
      )}

      {(medium.length > 0 || headlines.length > 0) && (
        <div className="grid gap-8">
          {medium.length > 0 && (
            <ul data-part="stories" className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-8 p-0 sm:grid-cols-3">
              {medium.map((q) => (
                <li key={q.slug} className="flex min-w-0 flex-col gap-3">
                  <FrontPhoto photo={photoFor(q)} drawing={drawingFor(q.slug)} locale={locale} category={q.category} aspect="aspect-[16/10]" sizes="(min-width: 640px) 33vw, 100vw" />
                  <AnswerCard q={q} locale={locale} t={t.question} topic={t.board.categories[q.category]} chance={t.call.chance} call={call(q)} copy={copy} className="flex-1 border-t-0 pt-0" />
                </li>
              ))}
            </ul>
          )}
          {headlines.length > 0 && <div className="border-t-2 border-ink">{headlineRows(headlines)}</div>}
        </div>
      )}

      {fill_.length > 0 && (
        <section aria-labelledby="more-open" className="grid gap-2 border-t-2 border-ink pt-3">
          <h2 id="more-open" className="m-0 font-display text-title font-extrabold tracking-tight">{t.today.moreOpenTitle}</h2>
          {headlineRows(fill_)}
        </section>
      )}

      <Link href={href(`/board?topic=${category}`)} className="justify-self-start text-body-sm font-semibold text-link underline underline-offset-4">{t.browse.seeOnBoard}</Link>
      <p className="m-0 text-caption text-ink-2">
        {t.legal.crowdForecast} {t.legal.noValue}
      </p>
      {isSports(category) && <SportsNotice footer={t.legal.sportsFooter} />}
    </div>
  );
}
