/*
 * Screen: a question.
 * One message: "CANsensus says 38%" (and how it got there).
 * One action: make your call (tap Yes or No, say how sure, save). Once it closes, the action becomes "see how your call did".
 * Look (zack, 2026-12-24: "make sure it matches"): the newsroom style of Home, Today and the topic pages. The topic
 * picture, a Newsreader headline, the big green number, then sections under thin rules instead of raised cards.
 */
import type { Metadata } from "next";
import { notFoundMetadata } from "@/lib/not-found-metadata";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CallPanel, type CalledItShare } from "@/components/call-panel";
import { CardMeta } from "@/components/card-meta";
import { FrontPhoto } from "@/components/front-photo";
import { photoFor } from "@/content/photos";
import { MIN_CROWD } from "@/lib/live-crowd";
import { CrowdBar } from "@/components/crowd-bar";
import { ForecastChart } from "@/components/forecast-chart";
import { LanguageSplit } from "@/components/language-split";
import { ProvinceSplit } from "@/components/province-split";
import { ShareBar } from "@/components/share-bar";
import { SocialPolls } from "@/components/social-polls";
import { NewsLine } from "@/components/news-line";
import { CrowdLine } from "@/components/crowd-line";
import { JsonLd } from "@/components/json-ld";
import { BRAND_NAME } from "@/lib/brand";
import { ScreenView } from "@/components/screen-view";
import { SourceCredit } from "@/components/source-credit";
import { SportsNotice } from "@/components/sports-notice";
import { StateNote } from "@/components/state-note";
import { sampleQuestions } from "@/content/sample-questions";
import { siteQuestion, siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { liveSocialPolls, withLiveCrowd, withLiveQuestion } from "@/lib/live";
import { isLocale, locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatEasternTime, formatLongDate, formatPercent, formatShortDate, formatVoters } from "@/lib/format";
import { cardTitle, callsCloseAt, crowdNow, crowdVerdict, hasCrowd, eventStart, isOpen, nextUp, questionState, resolutionTitle, scoreBadge, sourceUrl, topicRecord, weekMove, isSports } from "@/lib/question";
import { largestSwing } from "@/lib/swing";
import { provinceSummary } from "@/lib/province-summary";
import { askedByLabel } from "@/lib/asked-by";
import { hasCalledItCard } from "@/lib/share";
import { calledItShareUrl, questionSocialRows, socialPollLine, type SocialPoll, questionShareText, questionShareUrl, shareLinks, withAskedBy } from "@/lib/social";
import { AskedByLabel } from "@/components/asked-by-label";
import { siteUrl } from "@/lib/site-url";
import { fill } from "@/lib/text";
import { schemaOrg } from "@/lib/json-ld";

type Params = Promise<{ locale: string; slug: string }>;

// Built pages for the known questions; a question published since the build renders on first visit (no rebuild).
export const dynamicParams = true;

/** Real crowd numbers refresh every minute (ISR). */
export const revalidate = 60;

export function generateStaticParams() {
  return locales.flatMap((locale) => sampleQuestions.map((q) => ({ locale, slug: q.slug })));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const q = await siteQuestion(slug);
  if (!isLocale(locale) || !q) return notFoundMetadata(locale);
  return {
    title: q.question[locale],
    description: q.resolution.rule[locale],
    alternates: pageAlternates(locale, `/q/${slug}`),
    // The share card comes from opengraph-image.tsx beside this file, so no image is named here; X falls back to it for the large card.
    openGraph: {
      type: "website",
      siteName: BRAND_NAME,
      locale: `${locale}_CA`,
      title: q.question[locale],
      description: q.resolution.rule[locale],
      url: `/${locale}/q/${slug}`,
    },
    twitter: { card: "summary_large_image", title: q.question[locale], description: q.resolution.rule[locale] },
  };
}

export default async function QuestionPage({ params }: { params: Params }) {
  const { locale: raw, slug } = await params;
  const q = await withLiveQuestion(await siteQuestion(slug));
  if (!isLocale(raw) || !q) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const state = questionState(q, siteNow());
  const yes = crowdNow(q);
  // Real numbers only: before MIN_CROWD real calls there is no chart, split or comparison; the number sits at the 50% start.
  const crowd = hasCrowd(q);
  const pct = (v: number) => formatPercent(v, locale);
  const first = q.history[0] ?? yes;
  const swing = largestSwing(q.history);
  let chartSummary = fill(t.chart.summary, { days: q.history.length, from: pct(first), to: pct(yes) });
  if (swing !== null) {
    const days = swing.endIndex - swing.startIndex;
    const template =
      swing.change > 0 ? (days === 1 ? t.chart.swingUp : t.chart.swingUpDays) : days === 1 ? t.chart.swingDown : t.chart.swingDownDays;
    chartSummary += ` ${fill(template, { change: Math.abs(swing.change), days })}`;
  }
  const result = q.resolution.result;
  // A cancelled question has no answer: the result row says so, and nothing reads as yes or no.
  const answer = result ? (result.outcome === "cancelled" ? t.resolution.noAnswer : result.outcome === "yes" ? t.question.yes : t.question.no) : "";
  const settled = state === "resolved" || state === "disputed" || state === "closed" || state === "cancelled";
  // The number, ring, bar and voter count are always there on a question still taking calls (zack, 2026-12-24): a new
  // question reads 50% and "0 voters". A settled question with no real crowd says so instead.
  const showNumber = crowd || !settled;
  const start = eventStart(q);
  // How the crowd moved this week, beside the count. Open questions only: a settled number no longer moves.
  const move = settled ? null : weekMove(q);
  const moveText =
    move &&
    (move.direction === "flat"
      ? t.question.week.flat
      : move.points === 1
        ? t.question.week[move.direction === "up" ? "upOne" : "downOne"]
        : fill(t.question.week[move.direction], { n: String(move.points) }));

  // After the result: did Canada lean the right way, and how has it done on this topic? Scored, undisputed results only.
  // Every question with live crowd numbers where they exist, so the topic record and the next calls never mix in sample numbers.
  const all = await withLiveCrowd(await siteQuestions());
  const verdict = crowdVerdict(q);
  const record = verdict ? topicRecord(q, all) : null;
  const verdictText =
    verdict &&
    [
      t.question.verdict[verdict],
      record &&
        fill(t.question.verdict.topic, {
          topic: t.board.categories[q.category].toLocaleLowerCase(locale === "fr" ? "fr-CA" : "en-CA"),
          right: String(record.right),
          total: String(record.total),
        }),
    ]
      .filter(Boolean)
      .join(" ");

  const next = nextUp(q, all, siteNow());

  const note =
    state === "closingSoon"
      ? fill(t.stateNote.closingSoon, { date: formatLongDate(callsCloseAt(q), locale) })
      : state === "closed"
        ? fill(t.stateNote.closed, { date: formatLongDate(q.resolution.resolvesAt, locale) })
        : state === "resolved"
          ? fill(t.stateNote.resolved, { answer: answer.toLowerCase(), crowd: pct(yes) })
          : state === "disputed"
            ? t.stateNote.disputed
            : state === "cancelled"
              ? fill(t.stateNote.cancelled, { crowd: pct(yes) })
              : "";

  const base = siteUrl();
  const breadcrumb = schemaOrg("BreadcrumbList", {
    itemListElement: [
      { "@type": "ListItem", position: 1, name: BRAND_NAME, item: `${base}/${locale}` },
      { "@type": "ListItem", position: 2, name: t.board.categories[q.category], item: `${base}/${locale}/browse/${q.category}` },
      { "@type": "ListItem", position: 3, name: q.question[locale], item: `${base}/${locale}/q/${q.slug}` },
    ],
  });

  // "Share your call": offered by the panel only when this browser's call was right. The link names the question and
  // the side that happened, so it is worked out here from the result alone, with no tracking and nothing personal.
  // LEX: a guest or brand question carries its "Asked by" / "Sponsored by" label on the page, the cards and the posts.
  const askedBy = q.askedBy ? askedByLabel(q.askedBy, t.question.askedBy) : undefined;

  let calledItShare: CalledItShare | undefined;
  if (result && hasCalledItCard(q, result.outcome, siteNow())) {
    const url = calledItShareUrl(siteUrl(), locale, q.slug, result.outcome);
    const text = withAskedBy(fill(t.share.calledItText, { question: q.question[locale] }), askedBy);
    calledItShare = { t: t.share, text, url, links: shareLinks(text, url) };
  }

  // When calls close, worded once for the header and the call panel. Sports give the time, in Eastern time.
  const closes =
    isSports(q.category)
      ? fill(t.question.closesTime, { when: formatEasternTime(callsCloseAt(q), locale) })
      : `${t.question.closes} ${formatShortDate(callsCloseAt(q), locale)}`;

  const panel = (
    <CallPanel
      slug={q.slug}
      crowd={yes}
      locale={locale}
      t={t.call}
      legal={t.legal}
      canadaSays={settled ? t.question.canadaSaid : t.question.canadaSays}
      sides={{ yes: t.question.yes, no: t.question.no }}
      calls={q.forecasters}
      fewCalls={q.fewCalls}
      crowdShown={crowd}
      closes={closes}
      state={state}
      startsAt={isSports(q.category) ? start : undefined}
      scored={q.scored}
      outcome={result?.outcome}
      closedOn={formatLongDate(callsCloseAt(q), locale)}
      regions={{ values: q.provinces, hidden: q.hiddenProvinces, names: t.province.names, live: q.hiddenProvinces !== undefined }}
      calledItShare={calledItShare}
      flat
    />
  );

  // Social v1: plain question link, no tracking. Native poll totals sit apart from the crowd.
  const shareUrl = questionShareUrl(siteUrl(), locale, q.slug);
  const shareText = questionShareText(t.share, q.question[locale], { sports: isSports(q.category), askedBy, closed: !isOpen(state) });
  // Hand-entered totals from content, plus X polls the daily run found on @CANsensus (none while social voting is off).
  const contentPolls = q.socialPolls ?? [];
  const found = await liveSocialPolls(q.slug);
  const polls = [...contentPolls, ...found.filter((f) => !contentPolls.some((p) => p.url === f.url))];
  const socialRows = questionSocialRows({ ...q, socialPolls: polls }, locale, { pollsCloseBy: isSports(q.category) ? callsCloseAt(q) : undefined });
  // AEGIS: a real poll beats a made-up sample for the side-by-side.
  const firstPoll = (socialRows.find((r) => !r.poll.sample) ?? socialRows[0])?.poll;
  const pollName = (p: SocialPoll) =>
    fill(p.source === "reactions" ? t.social.reactionsLabel : p.source === "comments" ? t.social.commentsLabel : t.social.pollLabel, { platform: t.social.platforms[p.platform] });
  const social = (
    <SocialPolls
      title={t.social.title}
      label={t.social.label}
      openLabel={t.social.openPost}
      sampleLabel={polls.some((p) => p.sample) ? t.social.sample : undefined}
      compare={
        firstPoll && {
          canadaLabel: settled ? t.question.canadaSaid : t.question.canadaSays,
          canadaValue: formatPercent(yes, locale),
          canadaUnit: t.social.canadaUnit,
          canadaNote: t.social.canadaNote,
          pollLabel: pollName(firstPoll),
          pollValue: formatPercent((firstPoll.yes / (firstPoll.yes + firstPoll.no)) * 100, locale),
          pollUnit: t.social.pollUnit,
          pollNote: t.social.pollNote,
        }
      }
      rows={socialRows.map((r) => ({
        platform: r.platform,
        name: t.social.platforms[r.platform],
        line: socialPollLine(r.poll, t.social, locale),
        yes: (r.poll.yes / (r.poll.yes + r.poll.no)) * 100,
        href: r.url,
      }))}
    />
  );

  return (
    // Keyboard order is Back, then Yes/No, at every width. On desktop the call panel comes right after Back in the
    // DOM and the grid places it in the right column; on a phone it is hidden there and shown below the crowd's number.
    <article className="grid gap-4 lg:gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_1fr] lg:items-start">
      <JsonLd data={breadcrumb} />
      <ScreenView locale={locale} screen="question" slug={q.slug} state={state} />
      <Link href={`/${locale}`} className="justify-self-start text-body-sm font-semibold text-ink-2 hover:text-ink lg:col-start-1 lg:row-start-1">
        ← {t.question.back}
      </Link>

      <aside className="sticky top-20 hidden gap-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:grid">
        {panel}
        {social}
      </aside>

      <div className="grid min-w-0 gap-6 lg:gap-8 lg:col-start-1 lg:row-start-2">
        <header className="grid gap-3">
          {/* A short strip on a phone, so Yes and No are on the first screen without scrolling (zack, 2026-12-24).
              A game question has no picture at all (LEX: no team or league imagery). */}
          {!q.game && (
            <FrontPhoto photo={photoFor(q)} locale={locale} category={q.category} aspect="aspect-[4/1] md:aspect-[21/9]" sizes="(min-width: 1024px) 760px, 100vw" priority />
          )}
          {/* The same line as every card (TOPIC · Closes Mar 28), plus the state once it isn't simply open and whether it counts toward your record. */}
          <p className="m-0 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-caption text-ink-2">
            <span className="font-semibold uppercase tracking-widest">{t.board.categories[q.category]}</span>
            {state !== "open" && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold uppercase tracking-widest text-canada">{t.states[state]}</span>
              </>
            )}
            {/* "Counts toward your record" is the usual case, so a phone leaves it out to keep Yes and No on the first screen; a poll or an unscored question always says so. */}
            <span aria-hidden="true" className={scoreBadge(q) === "scored" ? "hidden sm:inline" : ""}>·</span>
            <span className={`uppercase tracking-wide ${scoreBadge(q) === "scored" ? "hidden sm:inline" : ""}`}>{t.question[scoreBadge(q)]}</span>
            {!settled && (
              <>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{closes}</span>
              </>
            )}
          </p>
          <AskedByLabel label={askedBy} className="text-body-sm" />
          <h1 className="m-0 font-headline text-headline font-semibold leading-tight tracking-tight text-balance md:text-display-sm">{q.question[locale]}</h1>
          {/* The news behind it, like a newsroom's dek: our own words, then the outlet and date as a link. */}
          {q.news && <NewsLine news={q.news} locale={locale} t={t.news} className="max-w-[62ch] text-body-lg" />}
          {/* A game question names its matchup and scheduled start in words only (LEX: no team or league logos, no photos). */}
          {q.game && (
            <p className="m-0 text-body-sm text-ink-2" data-testid="game-line">
              {fill(t.question.game, {
                league: t.question.leagues[q.game.league],
                away: q.game.away,
                home: q.game.home,
                when: formatEasternTime(q.game.startsAt, locale),
              })}
            </p>
          )}
          <StateNote state={state} title={t.states[state]}>
            {note}
          </StateNote>
        </header>

        {/* The page's one strong move, as on the front page: the big green number, its bar, and who stands behind it. */}
        <section aria-label={settled ? t.question.canadaSaid : t.question.canadaSays} className="grid gap-3">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {showNumber ? (
              <>
                <span className={`font-display text-display-lg font-extrabold leading-none tracking-tight tabular ${settled ? "text-ink" : "text-side-a-text"}`}>{pct(yes)}</span>
                <span className="text-body font-semibold text-ink-2">
                  {t.question.chance} · <span className="text-canada">{settled ? t.question.canadaSaid : t.question.canadaSays}</span>
                </span>
              </>
            ) : (
              <span className="font-display text-title font-bold text-balance text-ink">{t.question.noCrowd}</span>
            )}
            {/* A cancelled game already says so in the state line and the note: no pill beside its number. */}
            {result && result.outcome !== "cancelled" && (
              <span className="ml-auto self-center rounded-full bg-ink px-3 py-1 text-body-sm font-bold text-paper">{fill(t.resolution.answerIs, { answer })}</span>
            )}
          </p>
          {showNumber && <CrowdBar yes={yes} yesLabel={`${t.question.yes} ${pct(yes)}`} noLabel={`${t.question.no} ${pct(100 - yes)}`} />}
          {/* Who the number comes from. Under MIN_CROWD calls nobody's average stands behind it yet, so it says where it starts (zack, 2026-12-24). On a phone the week's move takes its own line. */}
          {showNumber && <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-ink-2">
            <span className={`size-2 rounded-full ${settled ? "bg-ink-3" : "bg-canada"}`} aria-hidden="true" />
            <span className="tabular">{formatVoters(q, locale, t.question)}</span>
            <span aria-hidden="true">·</span>
            <span>{crowd ? t.question.canadaSource : fill(t.question.startsAt, { start: pct(50), n: String(MIN_CROWD) })}</span>
            {move && moveText && crowd && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="inline-flex basis-full items-center gap-1 tabular sm:basis-auto">
                  {move.direction !== "flat" && (
                    <span aria-hidden="true" className={move.direction === "up" ? "text-side-a-text" : "text-side-b-text"}>
                      {move.direction === "up" ? "▲" : "▼"}
                    </span>
                  )}
                  {moveText}
                </span>
              </>
            )}
          </p>}
          {verdictText && <p className="m-0 max-w-[62ch] border-t border-line pt-3 text-body font-semibold">{verdictText}</p>}
        </section>

        <div className="grid gap-6 lg:hidden">
          {panel}
          {social}
        </div>

        <ShareBar t={t.share} text={shareText} url={shareUrl} links={shareLinks(shareText, shareUrl)} />

        {crowd && <section className="border-t-2 border-ink pt-5">
          <ForecastChart
            history={q.history}
            events={q.events.map((e) => ({ dayIndex: e.dayIndex, label: e.label[locale] }))}
            title={t.chart.title}
            format={pct}
            summary={chartSummary}
          />
        </section>}

        {/* The crowd, split two ways: ruled columns, not cards. Only once real calls stand behind it. */}
        {crowd && <div className="grid gap-8 md:grid-cols-2">
          <section className="border-t border-line pt-4">
            <ProvinceSplit
              values={q.provinces}
              title={t.province.title}
              summary={provinceSummary(q, t.province, pct)}
              hidden={q.hiddenProvinces}
              hiddenNote={t.province.hiddenNote}
              short={t.province.short}
              names={t.province.names}
              format={pct}
              relative
            />
          </section>
          {q.languages && (
            <section className="border-t border-line pt-4">
              <LanguageSplit
                en={q.languages.en}
                fr={q.languages.fr}
                title={t.language.title}
                enLabel={t.language.en}
                frLabel={t.language.fr}
                summary={fill(t.language.summary, { en: pct(q.languages.en), fr: pct(q.languages.fr) })}
                format={pct}
              />
            </section>
          )}
        </div>}

        {/* Why it moved: an upright, readable note with its sources as footnotes, not chips. */}
        {q.why && (
          <section aria-labelledby="why-title" className="grid gap-3 border-t-2 border-ink pt-5">
            <h2 id="why-title" className="m-0 font-display text-title font-extrabold tracking-tight text-balance">
              {t.why.title}
            </h2>
            <p className="m-0 text-caption font-bold uppercase tracking-wide text-ink-2">{t.why.byline}</p>
            <p className="m-0 max-w-[62ch] text-body-lg leading-relaxed text-ink">{q.why.body[locale]}</p>
            <div className="grid gap-1 border-t border-line pt-3 text-caption text-ink-2">
              <p className="m-0 font-bold">{t.why.sources}</p>
              <ol className="m-0 grid list-decimal gap-0.5 pl-5">
                {q.why.sources.map((s) => (
                  <li key={s.en}>{s[locale]}</li>
                ))}
              </ol>
              <p className="m-0 mt-1 italic">{t.why.note}</p>
            </div>
          </section>
        )}

        <section aria-labelledby="res-title" className="grid gap-3 border-t-2 border-ink pt-5">
          <h2 id="res-title" className="m-0 font-display text-title font-extrabold tracking-tight text-balance">
            {resolutionTitle(state, t.resolution)}
          </h2>
          <p className="m-0 max-w-[65ch] text-body">{q.resolution.rule[locale]}</p>
          <dl className="m-0 grid gap-3 text-body-sm sm:grid-cols-3">
            <div>
              <dt className="text-ink-2">{t.resolution.source}</dt>
              <dd className="m-0 font-semibold">
                <a href={sourceUrl(q.resolution.source, locale)} rel="noopener noreferrer" target="_blank" className="text-link underline underline-offset-4">
                  {q.resolution.source.name[locale]}
                </a>
              </dd>
            </div>
            <div>
              <dt className="text-ink-2">{result ? t.resolution.resolvedOn : t.resolution.resolvesOn}</dt>
              <dd className="m-0 font-semibold">{formatLongDate(result?.publishedAt ?? q.resolution.resolvesAt, locale)}</dd>
            </div>
            {result && (
              <div>
                <dt className="text-ink-2">{t.resolution.answer}</dt>
                <dd className="m-0 font-semibold">{answer}</dd>
              </div>
            )}
          </dl>
          <SourceCredit url={q.resolution.source.url} t={t.resolution.credit} />
          <p className="m-0 text-caption text-ink-2">{t.resolution.log}</p>
        </section>

        {/* The loop goes on: open questions to call next, same topic first. Plain ruled rows, not cards. */}
        {next.length > 0 && (
          <section aria-labelledby="next-title" className="grid gap-2 border-t-2 border-ink pt-5">
            <h2 id="next-title" className="m-0 font-display text-title font-extrabold tracking-tight text-balance">
              {t.question.nextUp.title}
            </h2>
            <ul className="m-0 grid list-none p-0">
              {next.map((o) => (
                <li key={o.slug} className="border-b border-line last:border-b-0">
                  <Link href={`/${locale}/q/${o.slug}`} className="group grid min-h-11 gap-1 py-3">
                    <CardMeta topic={t.board.categories[o.category]} closes={`${t.question.closes} ${formatShortDate(callsCloseAt(o), locale)}`} />
                    <span className="font-headline text-body-lg font-semibold text-ink text-balance group-hover:underline underline-offset-4">{cardTitle(o, locale)}</span>
                    <CrowdLine q={o} locale={locale} chance={t.call.chance} words={t.question} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="m-0 text-caption text-ink-2">
          {t.legal.crowdForecast} {t.legal.noValue}
        </p>
        {isSports(q.category) && <SportsNotice label={t.legal.sportsLabel} footer={t.legal.sportsFooter} />}
      </div>
    </article>
  );
}
