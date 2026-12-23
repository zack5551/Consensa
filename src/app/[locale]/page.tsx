/*
 * Screen: landing (home, /en and /fr), a newsroom front page with photos (homepage Option A, zack 2026-12-23).
 * One message: what Canada is calling today, led by the question in the news.
 * One action: answer the lead question (Yes or No), or make today's five calls.
 * Order, like a news site's front page: date masthead and topic nav, the lead question with its photo and news line,
 * three related questions, then "More questions" with photos; a numbered "Closing soon" rail and a small "How it works"
 * box on the side. Every count starts at zero on the live site ("No calls yet. Yours could be the first.").
 * Returning visitors whose calls got an answer since they were last here see a one-time "Since your last visit" panel first.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerCard } from "@/components/answer-card";
import { FrontPhoto } from "@/components/front-photo";
import { NewsLine } from "@/components/news-line";
import { ProvinceSplit } from "@/components/province-split";
import { ScreenView } from "@/components/screen-view";
import { SinceLastVisit } from "@/components/since-last-visit";
import { localeHref } from "@/components/shell/nav-items";
import { photoFor } from "@/content/photos";
import { todaysFive } from "@/content/sample-questions";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatDayHeading, formatPercent, formatShortDate } from "@/lib/format";
import { localizedAnswered } from "@/lib/come-back";
import { callsCloseAt, categories, crowdNow, hasCrowd, isOpen, provinces, questionState, type Question } from "@/lib/question";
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
  const f = l.front;
  const pct = (v: number) => formatPercent(v, locale);
  const href = (path: string) => localeHref(locale, path);
  const now = siteNow();

  const all = await withLiveCrowd(await siteQuestions());
  const open = all.filter((q) => isOpen(questionState(q, now)));
  const firstSlug = todaysFive(now, all, await recentCallCounts())[0]?.slug;
  const lead = all.find((q) => q.slug === firstSlug) ?? open[0] ?? all[0]!;
  const leadOpen = isOpen(questionState(lead, now));
  const leadPhoto = photoFor(lead);
  const byCalls = (a: Question, b: Question) => b.forecasters - a.forecasters;
  const others = open.filter((q) => q.slug !== lead.slug);
  // Related: the lead's own topic first, like the stories under a newspaper's lead, then the most called.
  const related = [...others.filter((q) => q.category === lead.category).sort(byCalls), ...others.filter((q) => q.category !== lead.category).sort(byCalls)].slice(0, 3);
  const more = others.filter((q) => !related.includes(q)).sort(byCalls).slice(0, 3);
  const closing = [...others].sort((a, b) => Date.parse(callsCloseAt(a)) - Date.parse(callsCloseAt(b))).slice(0, 4);
  // A topic shows in the nav only once it has open questions, so nobody lands on an empty page (coordinator, 2026-12-23).
  const topics = categories.filter((c) => open.some((q) => q.category === c));

  const kicker = "m-0 text-caption font-bold uppercase tracking-widest";
  const sectionTitle = "m-0 font-display text-title font-extrabold tracking-tight text-balance";
  const status = (q: Question) => fill(t.call.chance, { value: pct(crowdNow(q)) });
  const answer = (q: Question) => (
    <div className="grid grid-cols-2 gap-3">
      {(["yes", "no"] as const).map((s) => (
        <Link
          key={s}
          href={href(`/q/${q.slug}?call=${s}`)}
          aria-label={fill(t.today.answerLabel, { side: t.question[s], question: q.question[locale] })}
          className={`flex items-center justify-center rounded-control border-2 border-transparent font-bold press min-h-13 font-display text-title-sm ${s === "yes" ? "bg-side-a-soft text-side-a-text hover:border-side-a" : "bg-side-b-soft text-side-b-text hover:border-side-b"}`}
        >
          {t.question[s]}
        </Link>
      ))}
    </div>
  );
  // The news line (our own words, outlet, link and date), or the editor's "why it moved" note when there is no news line.
  const news = (q: Question, lines: string, size = "text-body-sm") =>
    q.news ? (
      <NewsLine news={q.news} locale={locale} t={t.news} clamp={lines} className={size} />
    ) : (
      q.why && (
        <p className={`m-0 ${lines} ${size} text-ink-2`}>
          {q.why.body[locale]} <span className="text-caption">{q.why.sources.map((s) => s[locale]).join(" · ")}</span>
        </p>
      )
    );

  return (
    <div className="grid gap-10 sm:gap-12">
      <ScreenView locale={locale} screen="landing" />

      {/* Shows once, only to someone whose calls got an answer since their last visit: their numbers stay in their browser. */}
      <SinceLastVisit
        items={localizedAnswered(all, locale, now)}
        t={t.comeBack}
        answerLabels={{ yes: t.question.yes, no: t.question.no, answerIs: t.resolution.answerIs }}
        recordHref={href("/record")}
        locale={locale}
        now={now.toISOString()}
      />

      {/* Masthead: the promise and today's date, then the topics, like a news site's section bar. */}
      <div className="grid gap-4 border-b border-line pb-3">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="grid gap-1">
            <h1 className="m-0 font-display text-title font-extrabold tracking-tight text-balance sm:text-headline">{l.title}</h1>
            <p className="m-0 text-body-sm text-ink-2 first-letter:uppercase">{formatDayHeading(now.toISOString(), locale, "America/Toronto")}</p>
          </div>
          <Link href={href("/today")} className="inline-block rounded-full bg-ink px-5 py-3 text-body-sm font-bold text-paper press not-active:hover:opacity-90">
            {l.primary}
          </Link>
        </div>
        <nav aria-label={f.topicsLabel}>
          <ul className="scroll-row m-0 flex list-none gap-x-6 gap-y-2 p-0 text-body-sm font-semibold whitespace-nowrap sm:flex-wrap">
            <li>
              <Link href={href("/board")} className="inline-block py-2 text-canada hover:underline underline-offset-4">{f.top}</Link>
            </li>
            {topics.map((c) => (
              <li key={c}>
                <Link href={href(`/browse/${c}`)} className="inline-block py-2 text-ink-2 hover:text-ink hover:underline underline-offset-4">{t.board.categories[c]}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          {/* The lead: photo, question, the news behind it, the crowd (or an invitation), and Yes / No. */}
          <article aria-labelledby="lead-q" className="grid grid-cols-1 gap-5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-8">
            {leadPhoto ? (
              <FrontPhoto photo={leadPhoto} locale={locale} topic={t.board.categories[lead.category]} aspect="aspect-[16/10] md:aspect-[4/3]" sizes="(min-width: 1024px) 520px, (min-width: 768px) 50vw, 100vw" priority />
            ) : (
              // No photo yet: a navy fact panel with how the question gets settled (Option B's panel), so the lead still looks finished.
              <div className="order-last grid content-between gap-6 rounded-card bg-ink p-6 text-paper sm:p-8 md:order-none md:min-h-80">
                <div className="grid gap-3">
                  <p className={`${kicker} opacity-80`}>{f.howSettled}</p>
                  <p className="m-0 line-clamp-5 font-display text-title-sm font-bold text-pretty sm:text-title">{lead.resolution.rule[locale]}</p>
                </div>
                <dl className="m-0 grid grid-cols-3 gap-3">
                  {([
                    [formatShortDate(callsCloseAt(lead), locale), f.callsClose],
                    [formatShortDate(lead.resolution.resolvesAt, locale), f.answerDue],
                    [lead.resolution.source.name[locale], f.whoDecides],
                  ] as const).map(([value, label]) => (
                    <div key={label} className="grid min-w-0 content-start gap-1 border-t border-paper/30 pt-3">
                      <dt className="order-2 text-caption opacity-80">{label}</dt>
                      <dd className="order-1 m-0 font-display text-body font-extrabold break-words sm:text-title-sm">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            <div className="grid min-w-0 content-start gap-4">
              <p className={`${kicker} text-ink-2`}>
                {t.board.categories[lead.category]}
                {(lead.news || lead.why) && <span className="text-canada"> · {f.inTheNews}</span>}
              </p>
              <h2 id="lead-q" className="m-0 font-display text-title font-extrabold tracking-tight text-balance sm:text-headline">
                <Link href={href(`/q/${lead.slug}`)} className="hover:underline underline-offset-4">{lead.question[locale]}</Link>
              </h2>
              {news(lead, "line-clamp-3", "text-body")}
              {hasCrowd(lead) ? (
                <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(crowdNow(lead))}</span>
                  <span className="text-body font-semibold text-ink-2">{t.question.chance} · {t.question.canadaSays}</span>
                </p>
              ) : (
                <p className="m-0 text-body font-semibold text-ink">{f.noCalls}</p>
              )}
              {leadOpen && answer(lead)}
              <p className="m-0 text-caption text-ink-2">
                {fill(f.answeredBy, { source: lead.resolution.source.name[locale] })} · {fill(f.closesOn, { date: formatShortDate(callsCloseAt(lead), locale) })}
              </p>
            </div>
          </article>

          {/* Three related questions under a rule, headline style. */}
          {related.length > 0 && (
            <ul aria-label={f.related} className="m-0 grid list-none grid-cols-1 gap-6 border-t border-line p-0 pt-6 sm:grid-cols-3">
              {related.map((q) => (
                <li key={q.slug} className="grid min-w-0 content-start gap-2">
                  <p className={`${kicker} text-ink-2`}>{t.board.categories[q.category]}</p>
                  <h3 className="m-0 font-display text-title-sm font-bold text-balance">
                    <Link href={href(`/q/${q.slug}`)} className="hover:underline underline-offset-4">{q.question[locale]}</Link>
                  </h3>
                  {news(q, "line-clamp-2")}
                  {hasCrowd(q) && <p className="m-0 text-body-sm font-bold text-side-a-text">{status(q)}</p>}
                </li>
              ))}
            </ul>
          )}

          {/* More questions, with photos: answer right from the card. */}
          {more.length > 0 && (
            <section aria-labelledby="more-title" className="grid gap-5 border-t-2 border-ink pt-5">
              <header className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="more-title" className="m-0 font-display text-title font-extrabold tracking-tight">{f.more}</h2>
                <Link href={href("/board")} className="text-body-sm font-semibold text-link underline underline-offset-4 active:opacity-70">{l.trending.all}</Link>
              </header>
              <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-6 p-0 sm:grid-cols-3">
                {more.map((q) => {
                  const photo = photoFor(q);
                  return (
                    // A photo on top once one is picked; the item itself is the same open, ruled one as on Today.
                    <li key={q.slug} className="flex min-w-0 flex-col gap-3">
                      {photo && <FrontPhoto photo={photo} locale={locale} topic={t.board.categories[q.category]} aspect="aspect-video" sizes="(min-width: 640px) 33vw, 100vw" />}
                      <AnswerCard q={q} locale={locale} t={t.question} topic={t.board.categories[q.category]} chance={t.call.chance} answerLabel={t.today.answerLabel} className="flex-1" />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-8" aria-label={f.sideLabel}>
          {/* What only CANsensus shows: the lead question, province by province (coordinator, 2026-12-23: read as us, not a copy).
              Until enough real calls are in, every tile reads "—" and the box invites the first call from each province. */}
          <section aria-labelledby="prov-title" className="grid gap-3 border-t-2 border-ink pt-3">
            <h2 id="prov-title" className="m-0 font-display text-title-sm font-extrabold">{f.provincesTitle}</h2>
            <p className="m-0 line-clamp-2 text-body-sm font-semibold text-ink">{lead.question[locale]}</p>
            <ProvinceSplit
              relative
              values={lead.provinces}
              title={hasCrowd(lead) ? t.province.title : f.provincesWaiting}
              summary={hasCrowd(lead) ? provinceSummary(lead, t.province, pct) : `${f.provincesWaiting}. ${f.provincesFirst}`}
              hidden={hasCrowd(lead) ? lead.hiddenProvinces : provinces}
              hiddenNote={hasCrowd(lead) ? t.province.hiddenNote : undefined}
              short={t.province.short}
              names={t.province.names}
              format={pct}
            />
            {!hasCrowd(lead) && <p className="m-0 text-body-sm text-ink-2">{f.provincesFirst}</p>}
            <Link href={href("/provinces")} className="text-body-sm font-bold text-link underline underline-offset-4">{f.provincesAll}</Link>
          </section>
          {closing.length > 0 && (
            <section aria-labelledby="closing-title" className="border-t-2 border-ink pt-3">
              <h2 id="closing-title" className="m-0 font-display text-title-sm font-extrabold">{f.closingSoon}</h2>
              <ol className="m-0 list-none p-0">
                {closing.map((q, i) => (
                  <li key={q.slug} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2 border-b border-line py-3">
                    <span className="font-display text-title-sm font-extrabold text-canada tabular" aria-hidden="true">{i + 1}</span>
                    <div className="grid gap-1">
                      <Link href={href(`/q/${q.slug}`)} className="text-body-sm font-semibold text-ink hover:underline underline-offset-4">{q.question[locale]}</Link>
                      <span className="text-caption text-ink-2">{fill(f.closesOn, { date: formatShortDate(callsCloseAt(q), locale) })}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {/* How it works, shrunk to a small box (zack: the big section was "too much"). The footer link lands here. */}
          <section id="how" aria-labelledby="how-title" className="grid scroll-mt-20 gap-2 border-t-2 border-ink pt-3">
            <h2 id="how-title" className="m-0 font-display text-title-sm font-extrabold">{l.how.title}</h2>
            <p className="m-0 text-body-sm text-ink-2">{f.howBody}</p>
            <Link href={href("/methodology")} className="text-body-sm font-bold text-link underline underline-offset-4">{f.howMore}</Link>
          </section>
        </aside>
      </div>

      {/* The disclaimer, one plain link from the home page (Sean, 2026-12-22: a link, not a pop-up). */}
      <p className="m-0 border-t border-line pt-4 text-caption text-ink-2">
        {t.legal.crowdForecast} {t.legal.noValue}{" "}
        <Link href={href("/disclaimer")} className="font-semibold text-link underline underline-offset-2">
          {t.legal.readDisclaimer}
        </Link>
      </p>

      {/* FAQ: short answers to what people ask first, folded. */}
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

    </div>
  );
}
