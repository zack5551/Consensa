/*
 * Screen: landing (home, /en and /fr).
 * One message: "What Canada thinks happens next", shown live with a real question and its province split.
 * One action: make today's five calls.
 * Returning visitors whose calls got an answer since they were last here see a one-time "Since your last visit" panel first.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CrowdBar, NoCrowdBar } from "@/components/crowd-bar";
import { QuestionCard } from "@/components/question-card";
import { ProvinceSplit } from "@/components/province-split";
import { ScreenView } from "@/components/screen-view";
import { SinceLastVisit } from "@/components/since-last-visit";
import { localeHref } from "@/components/shell/nav-items";
import { todaysFive } from "@/content/sample-questions";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { realNumbersOnly } from "@/lib/real-numbers";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatCount, formatPercent, formatShortDate, formatCallCount } from "@/lib/format";
import { buildLandingStats } from "@/lib/landing-stats";
import { localizedAnswered } from "@/lib/come-back";
import { callsCloseAt, categories, crowdNow, crowdRecord, hasCrowd, isOpen, questionState } from "@/lib/question";
import { provinceSummary } from "@/lib/province-summary";
import { fill } from "@/lib/text";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return { title: { absolute: t.meta.title }, alternates: pageAlternates(locale, "") };
}

/** Real crowd numbers refresh every minute (ISR). */
export const revalidate = 60;

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const l = t.landing;
  const pct = (v: number) => formatPercent(v, locale);
  const href = (path: string) => localeHref(locale, path);

  const sampleQuestions = await withLiveCrowd(await siteQuestions());
  const open = sampleQuestions.filter((q) => isOpen(questionState(q, siteNow())));
  const firstSlug = todaysFive(siteNow(), sampleQuestions, await recentCallCounts())[0]?.slug;
  const lead = sampleQuestions.find((q) => q.slug === firstSlug) ?? open[0] ?? sampleQuestions[0]!;
  const leadYes = crowdNow(lead);
  const trending = [...open].filter((q) => q.slug !== lead.slug).sort((a, b) => b.forecasters - a.forecasters).slice(0, 3);
  const more = [...open].filter((q) => q.slug !== lead.slug).sort((a, b) => b.forecasters - a.forecasters).slice(0, 6);
  const totalCalls = open.reduce((sum, q) => sum + q.forecasters, 0);
  const openByTopic = Object.fromEntries(categories.map((c) => [c, open.filter((q) => q.category === c).length])) as Record<(typeof categories)[number], number>;

  // The same list as /methodology (real crowds laid on), so the two pages always agree.
  const record = crowdRecord(sampleQuestions);
  const { stats, columns } = buildLandingStats({
    calls: totalCalls > 0 ? formatCount(totalCalls, locale) : null,
    open: formatCount(open.length, locale),
    record,
    labels: l.stats,
    formatCount: (n) => formatCount(n, locale),
    formatPercent: pct,
  });

  const kicker = "m-0 text-caption font-bold uppercase tracking-widest";
  const sectionTitle = "m-0 font-display text-headline font-bold tracking-tight text-balance";

  return (
    <div className="grid gap-16 sm:gap-24">
      <ScreenView locale={locale} screen="landing" />

      {/* Shows once, only to someone whose calls got an answer since their last visit: their numbers stay in their browser. */}
      <SinceLastVisit
        items={localizedAnswered(sampleQuestions, locale, siteNow())}
        t={t.comeBack}
        answerLabels={{ yes: t.question.yes, no: t.question.no, answerIs: t.resolution.answerIs }}
        recordHref={href("/record")}
        locale={locale}
        now={siteNow().toISOString()}
      />

      {/* Hero: the promise on the left, the proof (the day's lead question) on the right. */}
      <section aria-labelledby="hero-title" className="grid items-start gap-10 pt-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:pt-10">
        <div className="grid gap-6 lg:pt-6">
          <h1 id="hero-title" className="m-0 font-display text-display-sm font-extrabold tracking-tight text-balance sm:text-display">
            {l.title}
          </h1>
          <p className="m-0 max-w-[46ch] text-body-lg text-ink-2">{l.lede}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
            <Link href={href("/today")} className="inline-block rounded-full bg-ink px-5 py-3 text-body font-bold text-paper transition-[opacity,transform] duration-[var(--cn-duration-fast)] not-active:hover:opacity-90 active:translate-y-px">
              {l.primary}
            </Link>
            <Link href={href("/board")} className="py-3 text-body font-semibold text-ink underline decoration-line-strong underline-offset-8 transition-[color,text-decoration-color,opacity] duration-[var(--cn-duration-fast)] hover:decoration-ink active:opacity-70">
              {l.secondary}
            </Link>
          </div>
          {/* Open for calls: real questions right under the rule, so the front page leads with questions (zack, 2026-12-23). */}
          {trending.length > 0 && (
            <div className="grid gap-2 border-t border-line pt-4">
              <h2 className="m-0 text-body-sm font-bold text-canada">{l.trending.open}</h2>
              <ul className="m-0 grid list-none rounded-card border border-line bg-surface p-0 px-4 shadow-card">
                {trending.map((q) => (
                  <li key={q.slug} className="relative flex items-center justify-between gap-4 border-b border-line py-3 transition-colors duration-[var(--cn-duration-fast)] last:border-b-0 hover:bg-sunken">
                    <Link href={href(`/q/${q.slug}`)} className="text-body font-semibold text-ink text-balance after:absolute after:inset-0 hover:underline focus-visible:underline active:opacity-70">
                      {q.question[locale]}
                    </Link>
                    <span className="flex shrink-0 items-center gap-3">
                      {hasCrowd(q) ? (
                        <span className="flex items-baseline gap-1 whitespace-nowrap">
                          <span className="font-display text-title-sm font-extrabold text-side-a-text">{pct(crowdNow(q))}</span>
                          <span className="text-caption text-ink-2">{t.question.chance}</span>
                        </span>
                      ) : (
                        <span className="text-caption font-semibold text-ink-2">{t.question.firstCallShort}</span>
                      )}
                      {/* The whole row opens the question; the arrow says so. */}
                      <span className="text-title-sm text-ink-3" aria-hidden="true">→</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {/* The disclaimer, one plain link from the home page (Sean, 2026-12-22: a link, not a pop-up). */}
          <p className="m-0 text-caption text-ink-2">
            {t.legal.crowdForecast} {t.legal.noValue}{" "}
            <Link href={href("/disclaimer")} className="font-semibold text-link underline underline-offset-2">
              {t.legal.readDisclaimer}
            </Link>
          </p>
        </div>

        {/* The lead: one strong move, the biggest card on the page. */}
        <article aria-labelledby="showcase-q" className="relative grid gap-6 rounded-card border border-line bg-surface shadow-card p-5 sm:p-8">
          <p className={`${kicker} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
            <span className="text-canada">{hasCrowd(lead) ? l.showcaseLabel : l.showcaseOpenCalls}</span>
            <span className="font-semibold text-ink-2 tabular">
              {t.question.closes} {formatShortDate(callsCloseAt(lead), locale)}
            </span>
          </p>
          <h2 id="showcase-q" className="m-0 font-display text-title font-bold text-balance sm:text-headline">
            <Link href={href(`/q/${lead.slug}`)} className="after:absolute after:inset-0 after:rounded-card hover:underline focus-visible:underline active:opacity-70">
              {lead.question[locale]}
            </Link>
          </h2>
          {/* The news behind the question, like a front page: the approved "why it moved" note, with its sources named. */}
          {lead.why && (
            <div className="grid gap-1">
              <p className="m-0 line-clamp-3 max-w-[62ch] text-body text-ink">{lead.why.body[locale]}</p>
              <p className="m-0 text-caption text-ink-2">
                <span className="font-bold">{t.why.sources}:</span> {lead.why.sources.map((s) => s[locale]).join(" · ")}
              </p>
            </div>
          )}
          {hasCrowd(lead) ? (
            <>
              <div className="grid gap-3">
                {/* Label on top, then the number and "chance" on one baseline, all flush left. */}
                <p className="m-0 grid gap-1">
                  <span className="text-body-sm font-bold text-canada" aria-hidden>{t.question.canadaSays}</span>
                  <span className="flex items-baseline gap-2" aria-hidden>
                    <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(leadYes)}</span>
                    <span className="text-body text-ink-2">{t.question.chance}</span>
                  </span>
                  <span className="sr-only">{fill(l.showcaseSays, { value: pct(leadYes) })}</span>
                </p>
                <CrowdBar yes={leadYes} yesLabel={`${t.question.yes} ${pct(leadYes)}`} noLabel={`${t.question.no} ${pct(100 - leadYes)}`} />
              </div>
              {/* Make the call right from the front page: each answer opens the question with that side already chosen. */}
              <div className="relative z-10 grid grid-cols-2 gap-3">
                {(["yes", "no"] as const).map((s) => (
                  <Link
                    key={s}
                    href={href(`/q/${lead.slug}?call=${s}`)}
                    className={`flex min-h-14 items-center justify-center rounded-control border-2 border-transparent font-display text-title font-extrabold press ${s === "yes" ? "bg-side-a-soft text-side-a-text hover:border-side-a" : "bg-side-b-soft text-side-b-text hover:border-side-b"}`}
                  >
                    {t.question[s]}
                    <span className="sr-only"> · {lead.question[locale]}</span>
                  </Link>
                ))}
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
            <span className="font-semibold text-ink tabular">{hasCrowd(lead) ? fill(l.showcaseCount, { n: formatCallCount(lead, locale) }) : null}</span>
            <span className="font-semibold text-link underline underline-offset-4" aria-hidden="true">
              {l.showcaseOpen}
            </span>
          </p>
        </article>
      </section>

      {/* At a glance: big numbers under a rule, not tiles. */}
      <section aria-label={l.stats.label}>
        <dl className={`m-0 grid grid-cols-2 gap-x-6 gap-y-8 lg:gap-x-10 ${columns}`}>
          {stats.map(([value, label]) => (
            <div key={label} className="grid content-start gap-1 rounded-card border border-line bg-surface shadow-card p-4">
              <dt className="order-2 text-balance text-body-sm text-ink-2">{label}</dt>
              <dd className="order-1 m-0 font-display text-headline font-extrabold tabular lg:text-display-sm">{value}</dd>
            </div>
          ))}
        </dl>
        {!realNumbersOnly() && <p className="mt-4 mb-0 text-caption text-ink-2">{t.legal.sample}</p>}
      </section>

      {/* More questions, like a front page of cards: browse and pick one (zack, 2026-12-23, Polymarket's browsing layout, no money). */}
      {more.length > 0 && (
        <section aria-labelledby="trending-title" className="grid gap-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="trending-title" className={sectionTitle}>{l.trending.title}</h2>
            <Link href={href("/board")} className="text-body-sm font-semibold text-link underline underline-offset-4 active:opacity-70">
              {l.trending.all}
            </Link>
          </header>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {more.map((q) => (
              <QuestionCard key={q.slug} q={q} locale={locale} t={t.question} states={t.states} state={questionState(q, siteNow())} href={href(`/q/${q.slug}`)} />
            ))}
          </div>
        </section>
      )}

      {/* How it works: three numbered columns divided by hairlines. */}
      <section id="how" aria-labelledby="how-title" className="grid scroll-mt-20 gap-8">
        <header className="grid gap-2">
          <h2 id="how-title" className={sectionTitle}>{l.how.title}</h2>
          <p className="m-0 text-body-lg text-ink-2">{l.how.lede}</p>
        </header>
        <ol className="m-0 grid list-none border-y border-line p-0 max-md:divide-y md:grid-cols-3 md:divide-x divide-line">
          {(["call", "see", "record"] as const).map((key, i) => (
            <li key={key} className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-5 gap-y-2 py-6 md:grid-cols-1 md:px-8 md:py-8 md:first:pl-0 md:last:pr-0">
              <span className="row-span-2 font-display text-display leading-none text-ink-3 tabular md:row-span-1 md:pb-3" aria-hidden="true">{i + 1}</span>
              <h3 className="m-0 font-display text-title-sm font-bold">{l.how.steps[key].title}</h3>
              <p className="m-0 text-body text-ink-2">{l.how.steps[key].body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* What makes it different: a ruled list, statement on the left, reason on the right. */}
      <section aria-labelledby="diff-title" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
        <header className="grid content-start gap-3">
          <h2 id="diff-title" className={sectionTitle}>{l.different.title}</h2>
          <p className="m-0 text-body-lg text-ink-2">{l.different.lede}</p>
        </header>
        <ul className="m-0 grid list-none rounded-card border border-line bg-surface shadow-card px-4 sm:px-5">
          {Object.entries(l.different.points).map(([key, point]) => (
            <li key={key} className="grid gap-x-8 gap-y-1 border-b border-line py-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <h3 className="m-0 font-display text-title-sm font-bold text-balance">{point.title}</h3>
              <p className="m-0 text-body text-ink-2">{point.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Topics: an index, not a row of cards. */}
      <section aria-labelledby="topics-title" className="grid gap-6">
        <h2 id="topics-title" className={sectionTitle}>{l.topics.title}</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-y-6 p-0 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => (
            <li key={c} className="border-l border-line-strong">
              <Link href={href(`/browse/${c}`)} className="group grid h-full gap-0.5 px-4 py-1 active:opacity-70">
                <span className="font-display text-title-sm font-bold underline-offset-4 group-hover:underline">{t.board.categories[c]}</span>
                <span className="text-caption text-ink-2 tabular">{openByTopic[c] === 0 ? l.topics.none : openByTopic[c] === 1 ? l.topics.countOne : fill(l.topics.count, { n: openByTopic[c] })}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>


      {/* FAQ */}
      <section aria-labelledby="faq-title" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
        <h2 id="faq-title" className={sectionTitle}>{l.faq.title}</h2>
        <div className="grid divide-y divide-line border-y border-line">
          {Object.entries(l.faq.items).map(([key, item]) => (
            <details key={key} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-body-lg font-semibold active:opacity-70 [&::-webkit-details-marker]:hidden">
                {item.q}
                <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-ink-2 transition-transform duration-[var(--cn-duration-base)] group-open:rotate-45" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true">
                  <path d="M8 2v12M2 8h12" />
                </svg>
              </summary>
              <p className="mt-0 mb-5 max-w-[64ch] text-body text-ink-2">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Closing call to action: a last line on its own raised card. */}
      <section aria-labelledby="closing-title" className="grid gap-6 rounded-card border border-line bg-surface p-6 shadow-card sm:p-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-end lg:gap-16 lg:p-12">
        <h2 id="closing-title" className="m-0 font-display text-display-sm font-extrabold tracking-tight text-balance sm:text-display">{l.closing.title}</h2>
        <div className="grid justify-items-start gap-5">
          <p className="m-0 max-w-[44ch] text-body-lg text-ink-2">{l.closing.body}</p>
          <Link href={href("/today")} className="inline-block rounded-full bg-ink px-5 py-3 text-body font-bold text-paper transition-[opacity,transform] duration-[var(--cn-duration-fast)] not-active:hover:opacity-90 active:translate-y-px">
            {l.closing.action}
          </Link>
        </div>
      </section>
    </div>
  );
}
