import type { Locale } from "@/i18n/config";
import { formatShortDate } from "@/lib/format";
import type { News } from "@/lib/question";
import { fill } from "@/lib/text";

/**
 * The news behind a question, the way a newsroom writes a dek: one line in our own words, then the outlet and date as
 * a plain text link (LEX: named, linked and dated; no outlet logos). The link leaves the site, so it says so.
 */
export function NewsLine({
  news,
  locale,
  t,
  className = "",
  clamp = "",
}: {
  news: News;
  locale: Locale;
  t: { source: string; sourceLabel: string };
  className?: string;
  /** A line clamp for the summary on dense lists, e.g. "line-clamp-2". */
  clamp?: string;
}) {
  const date = formatShortDate(news.publishedAt, locale);
  return (
    <p className={`m-0 text-ink-2 ${className}`}>
      <span className={clamp ? `block ${clamp}` : ""}>{news.summary[locale]}</span>{" "}
      <a
        href={news.url}
        rel="noopener noreferrer external"
        target="_blank"
        aria-label={fill(t.sourceLabel, { outlet: news.outlet, date })}
        className="whitespace-nowrap text-caption font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
      >
        {fill(t.source, { outlet: news.outlet, date })}
      </a>
    </p>
  );
}
