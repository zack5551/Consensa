/*
 * Screen: media embed widget (/embed/en/boc-cut-dec-2026), for Canadian newsrooms to drop into an article.
 * One message: where Canada lands on this question right now, by province.
 * One action: make your call on CANsensus (opens in a new tab, tagged utm_source=embed).
 */
import { askedByLabel } from "@/lib/asked-by";
import { AskedByLabel } from "@/components/asked-by-label";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CrowdBar } from "@/components/crowd-bar";
import { ProvinceSplit } from "@/components/province-split";
import { SportsNotice } from "@/components/sports-notice";
import { Wordmark } from "@/components/wordmark";
import { sampleQuestions } from "@/content/sample-questions";
import { siteQuestion } from "@/lib/site-questions";
import { siteNow } from "@/lib/clock";
import { withLiveQuestion } from "@/lib/live";
import { isLocale, locales, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { crowdLine } from "@/lib/disclaimer";
import { formatPercent, formatVoters } from "@/lib/format";
import { crowdNow, hasCrowd, isOpen, questionState, isSports } from "@/lib/question";
import { provinceSummary } from "@/lib/province-summary";

type Params = Promise<{ locale: string; slug: string }>;

export const dynamicParams = true;

/** Real crowd numbers refresh every minute (ISR). */
export const revalidate = 60;

export function generateStaticParams() {
  return locales.flatMap((locale) => sampleQuestions.map((q) => ({ locale, slug: q.slug })));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const q = await siteQuestion(slug);
  if (!isLocale(locale) || !q) return {};
  return { title: q.question[locale], robots: { index: false } };
}

export default async function EmbedPage({ params }: { params: Params }) {
  const { locale: raw, slug } = await params;
  const q = await withLiveQuestion(await siteQuestion(slug));
  if (!isLocale(raw) || !q) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const yes = crowdNow(q);
  const pct = (v: number) => formatPercent(v, locale);
  const state = questionState(q, siteNow());
  const open = isOpen(state);
  const href = `/${locale}/q/${q.slug}?utm_source=embed`;

  return (
    <main className="mx-auto grid max-w-[560px] gap-3 rounded-card border border-line bg-surface p-4 text-ink shadow-card">
      <p className="m-0 flex items-center justify-between gap-2 border-b border-line pb-3 text-caption text-ink-2">
        <Wordmark className="text-body" />
        <span>{t.embed.poweredBy}</span>
      </p>
      <AskedByLabel label={q.askedBy && askedByLabel(q.askedBy, t.question.askedBy)} />
      <h1 className="m-0 font-display text-title-sm font-bold leading-snug text-balance">{q.question[locale]}</h1>
      {state === "cancelled" && <p className="m-0 text-body-sm text-ink-2">{t.share.cardCancelled}</p>}
      {/* The number and bar are always there on an open question (zack, 2026-12-24): 50% and "0 voters" to start. */}
      {(open || hasCrowd(q)) && (
        <>
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            <span className="text-body-sm font-bold text-canada">{open ? t.question.canadaSays : t.question.canadaSaid}</span>
            <span className="font-display text-headline font-semibold tabular text-side-a-text">{pct(yes)}</span>
            <span className="text-body-sm text-ink-2">{t.question.chance}</span>
          </p>
          <CrowdBar yes={yes} yesLabel={`${t.question.yes} ${pct(yes)}`} noLabel={`${t.question.no} ${pct(100 - yes)}`} />
        </>
      )}
      {hasCrowd(q) && (
        <ProvinceSplit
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-caption text-ink-2">
          {open || hasCrowd(q) ? formatVoters(q, locale, t.question) : null}
        </span>
        <a href={href} target="_blank" rel="noopener" className="rounded-full bg-ink px-3 py-2 text-body-sm font-bold text-paper hover:opacity-90 press">
          {open ? t.embed.cta : t.embed.closed} ↗
        </a>
      </div>
      {/* Every surface carries the no-money line, the embed on a newsroom's page included (LEX). */}
      <div className="grid gap-0.5 text-caption text-ink-2">
        <p className="m-0 font-bold text-ink">{t.legal.footer}</p>
        <p className="m-0">{crowdLine(q, hasCrowd(q), t.legal, locale)}</p>
        <p className="m-0">{t.legal.noValue}</p>
      </div>
      {isSports(q.category) && <SportsNotice label={t.legal.sportsLabel} footer={t.legal.sportsFooter} />}
    </main>
  );
}
