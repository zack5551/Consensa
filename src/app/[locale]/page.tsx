/*
 * Screen: landing (home, /en and /fr), a newsroom front page (homepage Option A, zack 2026-12-23; newsroom type, B).
 * One message: what Canada is calling today, led by the question in the news.
 * One action: answer the lead question (Yes or No), or make today's five calls.
 * Order, like a news site's front page: date masthead and topic nav, the lead question with its picture (a photo, or
 * our own topic artwork) and news line, three related questions, then "More questions" with pictures; a numbered "Closing soon" rail and a small "How it works"
 * box on the side. Questions show their short headline in the news face (Newsreader); every card has the same
 * "TOPIC · Closes date" line (zack, 2026-12-23). Every count starts at zero on the live site ("No calls yet. Yours could be the first.").
 * Further down (zack, 2026-12-23): topic sections, like a paper's, each a lead and three or four headlines from questions
 * not already on the page. The topic row lists topics first, then Board views (Closing soon, New) that open filtered.
 * Returning visitors whose calls got an answer since they were last here get the call sheet, at most once a day.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerCard } from "@/components/answer-card";
import { InlineCall } from "@/components/inline-call";
import { inlineCallCopy, inlineCallQuestion } from "@/components/inline-call-props";
import { CardMeta } from "@/components/card-meta";
import { FrontPhoto } from "@/components/front-photo";
import { FlipRow } from "@/components/flip-row";
import { TopicRow } from "@/components/topic-row";
import { matchesFilter, toBoardRow, type BoardFilter } from "@/lib/board";
import { NewsLine } from "@/components/news-line";
import { ProvinceSplit } from "@/components/province-split";
import { ScreenView } from "@/components/screen-view";
import { CallSheetAuto } from "@/components/call-sheet";
import { callSheetProps } from "@/components/call-sheet-props";
import { localeHref } from "@/components/shell/nav-items";
import { photoFor } from "@/content/photos";
import { todaysFive } from "@/content/sample-questions";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatDayHeading, formatPercent, formatShortDate } from "@/lib/format";
import { callsCloseAt, cardTitle, keepUnits, categories, crowdNow, hasCrowd, isOpen, questionState, type Question } from "@/lib/question";
import { provinceSummary } from "@/lib/province-summary";
import { fill } from "@/lib/text";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return { title: { absolute: t.meta.title }, alternates: pageAlternates(locale, "") };
}

/** Board views at the end of the topic row, in this order. */
const ROW_EXTRAS = ["closingSoon", "new"] as const satisfies readonly BoardFilter[];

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
  const five = todaysFive(now, all, await recentCallCounts());
  const lead = five[0] ?? open[0] ?? all[0]!;
  // The lead flips through today's five top questions (zack, 2026-12-23, like Kalshi's top story): arrows or swipe.
  const leads = five.length > 0 ? five : [lead];
  const byCalls = (a: Question, b: Question) => b.forecasters - a.forecasters;
  const others = open.filter((q) => !leads.includes(q));
  // Related: one question from each of three other topics, most called first, so the top of the page isn't one
  // topic's site; topped up from any topic when there are fewer than three. No question shows twice on the page.
  const related: Question[] = [];
  for (const q of [...others].sort(byCalls)) {
    if (related.length < 8 && !related.some((r) => r.category === q.category)) related.push(q);
  }
  for (const q of [...others].sort(byCalls)) if (related.length < 8 && !related.includes(q)) related.push(q);
  // More questions: three more topics again, away from the lead's and each other's, then topped up from any topic.
  const more: Question[] = [];
  const rest = others.filter((q) => !related.includes(q)).sort(byCalls);
  for (const q of rest) if (more.length < 3 && q.category !== lead.category && !more.some((m) => m.category === q.category)) more.push(q);
  for (const q of rest) if (more.length < 3 && !more.includes(q)) more.push(q);
  const closing = others
    .filter((q) => !related.includes(q) && !more.includes(q))
    .sort((a, b) => Date.parse(callsCloseAt(a)) - Date.parse(callsCloseAt(b)))
    .slice(0, 4);
  // Topic sections further down, like a paper's sections (zack, 2026-12-23): a lead and three or four headlines each,
  // from questions not already on the page. A section shows only when it has at least four.
  const onPage = new Set([...leads, ...related, ...more, ...closing].map((q) => q.slug));
  const groups = [
    { id: "money", cats: ["economy", "cost-of-living", "housing"], see: "economy" },
    { id: "sports", cats: ["hockey", "sports"], see: "hockey" },
    { id: "screen", cats: ["movies-tv", "music", "culture"], see: "movies-tv" },
    { id: "weather", cats: ["weather", "science", "travel", "tech"], see: "weather" },
    { id: "policy", cats: ["policy"], see: "policy" },
  ] as const;
  const sections = groups.flatMap((g) => {
    const list = open.filter((q) => (g.cats as readonly string[]).includes(q.category) && !onPage.has(q.slug)).sort(byCalls).slice(0, 5);
    if (list.length < 4) return [];
    list.forEach((q) => onPage.add(q.slug));
    return [{ ...g, list }];
  });
  // The end of the topic row: views of the Board that open on their own filter, shown only when they hold questions.
  // The order is one list, easy to change (zack is still deciding, 2026-12-23).
  const boardRows = all.map((q) => toBoardRow(q, now));
  const rowExtras = ROW_EXTRAS.filter((show) => boardRows.some((r) => matchesFilter(r, show, new Set()))).map((show) => ({
    href: href(`/board?show=${show}`),
    label: t.board.filters[show],
  }));
  // A topic shows in the nav only once it has open questions, so nobody lands on an empty page (coordinator, 2026-12-23).
  const topics = categories.filter((c) => open.some((q) => q.category === c));

  const closes = (q: Question) => `${t.question.closes} ${formatShortDate(callsCloseAt(q), locale)}`;
  const sectionTitle = "m-0 font-display text-title font-extrabold tracking-tight text-balance";
  const status = (q: Question) => fill(t.call.chance, { value: pct(crowdNow(q)) });
  const copy = inlineCallCopy(t);
  const call = (q: Question) => inlineCallQuestion(q, questionState(q, now), locale, t);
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 sm:gap-12">
      <ScreenView locale={locale} screen="landing" />

      {/* The call sheet: opens by itself at most once a day, after one of your calls got its answer. Your numbers stay in your browser. */}
      <CallSheetAuto {...callSheetProps(all, locale, now)} />

      {/* Masthead: the promise and today's date, then the topics, like a news site's section bar. */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 border-b border-line pb-1">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="grid gap-1">
            {/* Quiet, like a paper's dateline: the lead question is the one big thing on the page. */}
            <p className="m-0 text-body-sm text-ink-2 first-letter:uppercase">{formatDayHeading(now.toISOString(), locale, "America/Toronto")}</p>
            <h1 className="m-0 font-display text-body-lg font-bold">{l.title}</h1>
          </div>
          <Link href={href("/today")} className="inline-block rounded-full bg-ink px-5 py-3 text-body-sm font-bold text-paper press not-active:hover:opacity-90">
            {l.primary}
          </Link>
        </div>
        <TopicRow
          label={f.topicsLabel}
          previous={f.previous}
          next={f.next}
          items={[
            { href: href("/board"), label: f.top, accent: true },
            ...topics.map((c) => ({ href: href(`/browse/${c}`), label: t.board.categories[c] })),
            ...rowExtras,
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          {/* The lead: a wide picture, then the headline, the news behind it (or the exact question), the crowd (or an
              invitation), Yes / No, and one small line on how it's settled. */}
          <FlipRow variant="lead" pictureAspect="aspect-[16/10] md:aspect-[21/9]" labels={{ label: f.topStories, previous: f.previous, next: f.next, itemOf: f.itemOf }}>
            {leads.map((lead, i) => (
            <article key={lead.slug} aria-labelledby={`lead-q-${i}`} className="grid gap-5">
              <FrontPhoto photo={photoFor(lead)} locale={locale} category={lead.category} aspect="aspect-[16/10] md:aspect-[21/9]" sizes="(min-width: 1024px) 760px, 100vw" priority={i === 0} />
              <div className="grid max-w-3xl min-w-0 content-start gap-4">
                <CardMeta topic={t.board.categories[lead.category]} pin={lead.news || lead.why ? f.inTheNews : undefined} closes={closes(lead)} />
                <h2 id={`lead-q-${i}`} className="m-0 font-headline text-headline font-semibold tracking-tight text-balance md:text-display-sm">
                  <Link href={href(`/q/${lead.slug}`)} className="hover:underline underline-offset-4">{cardTitle(lead, locale)}</Link>
                </h2>
                {/* The news line when there is one; otherwise, under a short headline, the exact question it stands for. */}
                {news(lead, "line-clamp-3", "text-body-lg") ||
                  (lead.headline && <p className="m-0 text-body-lg text-ink-2 text-pretty">{keepUnits(lead.question[locale])}</p>)}
                {hasCrowd(lead) ? (
                  <p className="m-0 flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text">{pct(crowdNow(lead))}</span>
                    <span className="text-body font-semibold text-ink-2">{t.question.chance} · {t.question.canadaSays}</span>
                  </p>
                ) : (
                  <p className="m-0 text-body font-semibold text-ink">{f.noCalls}</p>
                )}
                {isOpen(questionState(lead, now)) && <InlineCall q={call(lead)} copy={copy} locale={locale} size="lg" />}
                <p className="m-0 text-caption text-ink-2">
                  {fill(f.settled, {
                    source: lead.resolution.source.name[locale],
                    close: formatShortDate(callsCloseAt(lead), locale),
                    due: formatShortDate(lead.resolution.resolvesAt, locale),
                  })}{" "}
                  · <Link href={href(`/q/${lead.slug}`)} className="font-semibold text-link underline underline-offset-2">{f.exact}</Link>
                </p>
              </div>
            </article>
            ))}
          </FlipRow>

          {/* Three related questions under a rule, headline style. */}
          {related.length > 0 && (
            <FlipRow
              variant="row"
              className="border-t border-line pt-4"
              heading={<h2 className="m-0 text-caption font-semibold tracking-widest text-ink-2 uppercase">{f.related}</h2>}
              labels={{ label: f.related, previous: f.previous, next: f.next, itemOf: f.itemOf }}
            >
              {related.map((q) => (
                <div key={q.slug} className="grid min-w-0 content-start gap-2">
                  <CardMeta topic={t.board.categories[q.category]} closes={closes(q)} />
                  <h3 className="m-0 font-headline text-title-sm font-semibold text-balance">
                    <Link href={href(`/q/${q.slug}`)} className="hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
                  </h3>
                  {news(q, "line-clamp-2")}
                  {hasCrowd(q) && <p className="m-0 text-body-sm font-bold text-side-a-text">{status(q)}</p>}
                </div>
              ))}
            </FlipRow>
          )}

          {/* More questions, with pictures: answer right from the card. */}
          {more.length > 0 && (
            <section aria-labelledby="more-title" className="grid gap-5 border-t-2 border-ink pt-5">
              <header className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="more-title" className="m-0 font-display text-title font-extrabold tracking-tight">{f.more}</h2>
                <Link href={href("/board")} className="text-body-sm font-semibold text-link underline underline-offset-4 active:opacity-70">{l.trending.all}</Link>
              </header>
              <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-6 p-0 sm:grid-cols-3">
                {more.map((q) => {
                  return (
                    // A picture on top (a photo, or the topic's artwork); the item itself is the same open, ruled one as on Today.
                    <li key={q.slug} className="flex min-w-0 flex-col gap-3">
                      {/* On a phone the cards go without pictures, so three of them don't fill three screens. */}
                      <FrontPhoto photo={photoFor(q)} locale={locale} category={q.category} aspect="aspect-[16/10]" sizes="240px" className="hidden sm:block" />
                      <AnswerCard q={q} locale={locale} t={t.question} topic={t.board.categories[q.category]} chance={t.call.chance} call={call(q)} copy={copy} className="flex-1" />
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
            {hasCrowd(lead) ? (
            <>
            <p className="m-0 line-clamp-2 text-body-sm font-semibold text-ink">{cardTitle(lead, locale)}</p>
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
              // Before the first calls, one plain line instead of a grid of empty tiles (no clutter, zack 2026-12-22).
              <p className="m-0 text-body-sm text-ink-2">{f.provincesWaiting}. {f.provincesFirst}</p>
            )}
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
                      <CardMeta topic={t.board.categories[q.category]} closes={closes(q)} />
                      <Link href={href(`/q/${q.slug}`)} className="font-headline text-body font-semibold text-ink hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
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

      {/* Topic sections: each a lead and its headlines under a strong rule; the layout turns from one to the next, like
          a newspaper's pages (picture left, picture right, then a row of four headlines with no pictures, so one topic's
          drawing never repeats side by side). */}
      {sections.map((sec, si) => {
        const [top, ...heads] = sec.list;
        const layout = si % 3;
        const title = f.sections[sec.id];
        const headList = (
          <ul className="m-0 grid list-none content-start divide-y divide-line p-0">
            {heads.map((q) => (
              <li key={q.slug} className="grid gap-1 py-3 first:pt-0">
                <CardMeta topic={t.board.categories[q.category]} closes={closes(q)} />
                <Link href={href(`/q/${q.slug}`)} className="font-headline text-body-lg font-semibold text-ink text-balance hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
              </li>
            ))}
          </ul>
        );
        const leadStory = (
          <article className="grid min-w-0 content-start gap-3">
            <FrontPhoto photo={photoFor(top!)} locale={locale} category={top!.category} aspect="aspect-[21/9]" sizes="(min-width: 1024px) 640px, 100vw" />
            <CardMeta topic={t.board.categories[top!.category]} closes={closes(top!)} />
            <h3 className="m-0 font-headline text-headline font-semibold tracking-tight text-balance">
              <Link href={href(`/q/${top!.slug}`)} className="hover:underline underline-offset-4">{cardTitle(top!, locale)}</Link>
            </h3>
            {news(top!, "line-clamp-2", "text-body")}
            {hasCrowd(top!) ? <p className="m-0 text-body-sm font-bold text-side-a-text">{status(top!)}</p> : <p className="m-0 text-body-sm font-semibold text-ink-2">{f.noCalls}</p>}
            {isOpen(questionState(top!, now)) && <InlineCall q={call(top!)} copy={copy} locale={locale} />}
          </article>
        );
        return (
          <section key={sec.id} aria-labelledby={`sec-${sec.id}`} className="grid gap-5 border-t-2 border-ink pt-3">
            <header className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id={`sec-${sec.id}`} className={sectionTitle}>{title}</h2>
              <Link href={href(`/browse/${sec.see}`)} className="text-body-sm font-semibold text-link underline underline-offset-4">{f.seeAll}</Link>
            </header>
            {layout === 2 ? (
              <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-6 p-0 sm:grid-cols-2 lg:grid-cols-4">
                {sec.list.slice(0, 4).map((q) => (
                  <li key={q.slug} className="grid min-w-0 content-start gap-2 border-t border-line pt-3">
                    <CardMeta topic={t.board.categories[q.category]} closes={closes(q)} />
                    <h3 className="m-0 font-headline text-title-sm font-semibold text-balance">
                      <Link href={href(`/q/${q.slug}`)} className="hover:underline underline-offset-4">{cardTitle(q, locale)}</Link>
                    </h3>
                  </li>
                ))}
              </ul>
            ) : (
              <div className={`grid grid-cols-1 gap-8 lg:gap-12 ${layout === 0 ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"}`}>
                {layout === 0 ? (
                  <>
                    {leadStory}
                    {headList}
                  </>
                ) : (
                  <>
                    <div className="order-2 lg:order-1">{headList}</div>
                    <div className="order-1 lg:order-2">{leadStory}</div>
                  </>
                )}
              </div>
            )}
          </section>
        );
      })}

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
