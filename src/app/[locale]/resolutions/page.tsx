/*
 * Screen: public resolution log.
 * One message: every result, its official source, and how the crowd did. Nothing hidden.
 * One action: open a resolved question.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskedByLabel } from "@/components/asked-by-label";
import { ScreenView } from "@/components/screen-view";
import { SourceCredit } from "@/components/source-credit";
import { StatTile } from "@/components/stat-tile";
import { StateBadge } from "@/components/state-badge";
import { sampleQuestions } from "@/content/sample-questions";
import { siteNow } from "@/lib/clock";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { formatBrier, formatLongDate, formatPercent } from "@/lib/format";
import { crowdBrier, crowdNow, crowdRecord, isOpen, questionState, sourceUrl, hasCrowd } from "@/lib/question";
import { fill } from "@/lib/text";
import { askedByLabel } from "@/lib/asked-by";

/** Open, closed and settled states follow the real clock, so the page is rebuilt every few minutes. */
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).log.title, description: getDictionary(locale).meta.resolutionsDescription, alternates: pageAlternates(locale, "/resolutions") };
}

export default async function ResolutionsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const rows = sampleQuestions
    .map((q) => ({ q, state: questionState(q, siteNow()) }))
    .filter(({ state }) => !isOpen(state))
    .sort((a, b) => Date.parse(b.q.resolution.result?.publishedAt ?? b.q.closesAt) - Date.parse(a.q.resolution.result?.publishedAt ?? a.q.closesAt));
  const c = t.log.columns;
  const m = t.methodology.record;
  const record = crowdRecord(rows.map(({ q }) => q));

  return (
    <div className="grid gap-10">
      <ScreenView locale={locale} screen="resolutions" />
      <header className="grid max-w-[68ch] gap-3">
        <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.log.title}</h1>
        <p className="m-0 text-body-lg text-ink-2">{t.log.intro}</p>
        <p className="m-0 text-body-sm text-ink-2">
          {fill(t.log.summary, { n: rows.length })}{" "}
          <Link href={`/${locale}/methodology#resolution`} className="font-semibold text-link underline underline-offset-4">
            {t.log.methodologyLink}
          </Link>
        </p>
      </header>

      {/* The crowd's track record first, so the log below reads as its evidence. Hidden until a question is scored. */}
      {record.resolved > 0 && (
        <section aria-labelledby="record-h" className="grid gap-4">
          <h2 id="record-h" className="m-0 font-display text-title font-bold text-balance">{m.title}</h2>
          <dl className="m-0 grid gap-4 sm:grid-cols-3">
            <StatTile label={m.rightSide} value={record.rightSide === null ? "—" : formatPercent(record.rightSide, locale)} />
            <StatTile label={m.brier} value={record.meanBrier === null ? "—" : formatBrier(record.meanBrier, locale)} />
            <StatTile label={m.resolved} value={String(record.resolved)} />
          </dl>
        </section>
      )}

      <ol className="m-0 grid list-none rounded-card border border-line bg-surface shadow-card px-4 sm:px-5">
        {rows.map(({ q, state }) => {
          const r = q.resolution.result;
          const brier = crowdBrier(q);
          return (
            <li key={q.slug} className="grid gap-3 border-b border-line py-6">
              <div className="flex flex-wrap items-center gap-2 text-caption text-ink-2">
                <StateBadge state={state} label={t.states[state]} />
                <span>{formatLongDate(r?.publishedAt ?? q.resolution.resolvesAt, locale)}</span>
              </div>
              <AskedByLabel label={q.askedBy && askedByLabel(q.askedBy, t.question.askedBy)} />
              <h2 className="m-0 font-display text-title-sm font-bold leading-snug tracking-tight text-balance sm:text-title">
                <Link href={`/${locale}/q/${q.slug}`} className="hover:underline">
                  {q.question[locale]}
                </Link>
              </h2>
              <dl className="m-0 grid grid-cols-2 gap-4 text-body-sm sm:grid-cols-4">
                <div>
                  <dt className="text-ink-2">{c.answer}</dt>
                  <dd className="m-0 font-display text-title-sm font-bold">{r ? (r.outcome === "cancelled" ? t.states.cancelled : r.outcome === "yes" ? t.question.yes : t.question.no) : t.log.pending}</dd>
                </div>
                <div>
                  <dt className="text-ink-2">{c.crowd}</dt>
                  <dd className="m-0 font-display text-title-sm font-bold tabular">{hasCrowd(q) ? formatPercent(crowdNow(q), locale) : "—"}</dd>
                </div>
                <div>
                  <dt className="text-ink-2">{c.brier}</dt>
                  <dd className="m-0 font-display text-title-sm font-bold tabular">{brier === null ? "—" : formatBrier(brier, locale)}</dd>
                </div>
                <div>
                  <dt className="text-ink-2">{c.source}</dt>
                  <dd className="m-0">
                    <a href={sourceUrl(q.resolution.source, locale)} rel="noopener noreferrer" target="_blank" className="font-semibold text-link underline underline-offset-4">
                      {q.resolution.source.name[locale]}
                    </a>
                  </dd>
                </div>
              </dl>
              <SourceCredit url={q.resolution.source.url} t={t.resolution.credit} />
              {state === "disputed" && <p className="m-0 rounded-control bg-side-b-soft px-3 py-2 text-body-sm">{t.log.reviewNote}</p>}
            </li>
          );
        })}
      </ol>
      <p className="m-0 text-caption text-ink-2">
          {t.legal.crowdForecast} {t.legal.noValue}
        </p>
    </div>
  );
}
