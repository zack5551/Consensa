/*
 * Screen: the Board (power users).
 * One message: every question in one place, with the latest numbers and how they moved.
 * One action: filter to what you care about and open a question.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { boardStrings } from "@/components/board-strings";
import { BoardView } from "@/components/board-view";
import { ScreenView } from "@/components/screen-view";
import { Icon } from "@/components/shell/icons";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { NumbersAsOf } from "@/components/day-move";
import { formatEasternTime } from "@/lib/format";
import { fill } from "@/lib/text";
import { recentCallCounts, withLiveCrowd } from "@/lib/live";
import { upcomingEvents } from "@/lib/heat";
import { EventStrip } from "@/components/event-strip";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { toBoardRow, topMovers } from "@/lib/board";
import { TopMovers } from "@/components/top-movers";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return { title: t.board.title, description: t.board.subtitle, alternates: pageAlternates(locale, "/board") };
}

/** Real crowd numbers refresh every minute (ISR). */
export const revalidate = 60;

export default async function BoardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const [questions, recent] = await Promise.all([siteQuestions().then(withLiveCrowd), recentCallCounts()]);
  const rows = questions.map((q) => toBoardRow(q, siteNow(), recent.get(q.slug) ?? 0));
  const events = upcomingEvents(questions, siteNow());

  return (
    <div className="grid gap-10">
      <ScreenView locale={locale} screen="board" />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-3">
          <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.board.title}</h1>
          <p className="m-0 max-w-[60ch] text-body-lg text-ink-2">{t.board.subtitle}</p>
          <NumbersAsOf label={fill(t.board.asOf, { time: formatEasternTime(siteNow().toISOString(), locale) })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/${locale}/browse`} className="inline-flex min-h-10 items-center rounded-control border border-line px-3 py-2 text-body-sm font-semibold hover:bg-sunken">
            {t.browse.title}
          </Link>
          <Link href={`/${locale}/search`} className="inline-flex min-h-10 items-center gap-2 rounded-control border border-line px-3 py-2 text-body-sm font-semibold hover:bg-sunken">
            <Icon name="search" className="size-4" />
            {t.nav.search}
          </Link>
        </div>
      </header>
      <EventStrip events={events} locale={locale} t={t} now={siteNow()} />
      <TopMovers rows={topMovers(rows)} locale={locale} t={t.board} />
      <BoardView rows={rows} locale={locale} t={boardStrings(t)} todayHref={`/${locale}/today`} />
      <p className="m-0 text-caption text-ink-2">
          {t.legal.crowdForecast} {t.legal.noValue}
        </p>
    </div>
  );
}
