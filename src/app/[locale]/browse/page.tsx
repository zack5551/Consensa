/*
 * Screen: browse by topic.
 * One message: Canada's questions, grouped by what they're about, each with where the crowd stands.
 * One action: open a topic.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CrowdBar, NoCrowdBar } from "@/components/crowd-bar";
import { ScreenView } from "@/components/screen-view";
import { Icon } from "@/components/shell/icons";
import { siteQuestions } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatCount, formatPercent } from "@/lib/format";
import { categories, crowdNow, hasCrowd, isOpen, questionState } from "@/lib/question";
import { withLiveCrowd } from "@/lib/live";
import { fill } from "@/lib/text";

/** Open, closed and settled states follow the real clock, so the page is rebuilt every few minutes. */
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  return { title: t.browse.title, description: t.browse.subtitle, alternates: pageAlternates(locale, "/browse") };
}

export default async function BrowsePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const pct = (v: number) => formatPercent(v, locale);

  const all = await withLiveCrowd(await siteQuestions());
  const topics = categories.map((c) => {
    const inTopic = all.filter((q) => q.category === c);
    const open = inTopic.filter((q) => isOpen(questionState(q, siteNow())));
    const lead = [...open].sort((a, b) => b.forecasters - a.forecasters)[0];
    const calls = inTopic.reduce((n, q) => n + q.forecasters, 0);
    return { c, open: open.length, lead, calls };
  })
    // Topics with open questions first, so the page leads with what you can call today; empty ones keep their place after.
    .sort((a, b) => Number(b.open > 0) - Number(a.open > 0));

  return (
    <div className="grid gap-12">
      <ScreenView locale={locale} screen="browse" />
      <header className="grid gap-3">
        <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.browse.title}</h1>
        <p className="m-0 max-w-[60ch] text-body-lg text-ink-2">{t.browse.subtitle}</p>
      </header>
      <ul className="m-0 grid list-none gap-x-8 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {topics.map(({ c, open, lead, calls }) => (
          <li key={c} className="relative grid content-start gap-4 rounded-card border border-line bg-surface shadow-card p-5">
            <div className="grid gap-1">
              <h2 className="m-0 flex items-center justify-between gap-2 font-display text-title font-bold tracking-tight">
                <Link href={`/${locale}/browse/${c}`} className="after:absolute after:inset-0 hover:underline focus-visible:underline">
                  {t.board.categories[c]}
                </Link>
                <Icon name="arrow" className="size-4 text-ink-2" />
              </h2>
              <p className="m-0 text-body-sm text-ink-2">{t.browse.topics[c]}</p>
            </div>
            {lead ? (
              <div className="grid gap-2">
                <p className="m-0 text-caption font-semibold uppercase tracking-wide text-ink-2">{hasCrowd(lead) ? t.browse.mostCalled : t.browse.openNow}</p>
                <p className="m-0 font-display text-body font-bold leading-snug text-balance">{lead.question[locale]}</p>
                {hasCrowd(lead) ? (
                  <CrowdBar yes={crowdNow(lead)} yesLabel={`${t.question.yes} ${pct(crowdNow(lead))}`} noLabel={`${t.question.no} ${pct(100 - crowdNow(lead))}`} />
                ) : (
                  <NoCrowdBar label={t.question.firstCall} />
                )}
              </div>
            ) : (
              <p className="m-0 text-body-sm text-ink-2">{t.browse.noneOpen}</p>
            )}
            <p className="m-0 flex gap-3 text-caption text-ink-2 tabular">
              <span className="font-semibold text-ink">{open === 1 ? t.browse.openCountOne : fill(t.browse.openCount, { n: formatCount(open, locale) })}</span>
              {calls > 0 && <span>{fill(t.browse.calls, { n: formatCount(calls, locale) })}</span>}
            </p>
          </li>
        ))}
      </ul>
      <p className="m-0 text-caption text-ink-2">
          {t.legal.crowdForecast} {t.legal.noValue}
        </p>
    </div>
  );
}
