import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { formatPercent } from "@/lib/format";
import { cardTitle, crowdNow, hasCrowd, type Question } from "@/lib/question";
import { YourCallBadge } from "./your-call-badge";

type Props = {
  questions: readonly Question[];
  locale: Locale;
  title: string;
  /** "chance" / "de chances", after the number, as on the lead card. */
  chance: string;
  href: (slug: string) => string;
  /** "Your call: {value}", shown on a row once you've called it. */
  yourCall?: string;
};

/** A short list of open questions, one tappable row each: the question, "64% chance", an arrow. A row with no number
 * yet shows only its arrow, so "New" isn't repeated down the list. */
export function OpenForCalls({ questions, locale, title, chance, href, yourCall }: Props) {
  if (questions.length === 0) return null;
  return (
    // News style: a heading on a strong rule, then hairline rows. No card around it (cards are kept for the lead).
    <section className="grid min-w-0 grid-cols-1 border-t-2 border-ink pt-3" aria-label={title}>
      <h2 className="m-0 font-display text-title-sm font-extrabold">{title}</h2>
      <ul className="m-0 grid list-none p-0">
        {questions.map((q) => (
          <li key={q.slug} className="group relative flex items-center justify-between gap-4 border-b border-line py-3">
            <span className="grid min-w-0 justify-items-start gap-1">
              <Link href={href(q.slug)} className="font-headline text-body-lg font-semibold text-ink text-balance after:absolute after:inset-0 hover:underline focus-visible:underline active:opacity-70">
                {cardTitle(q, locale)}
              </Link>
              {yourCall && <YourCallBadge slug={q.slug} template={yourCall} format={locale} />}
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {hasCrowd(q) ? (
                <span className="flex flex-col items-end whitespace-nowrap sm:flex-row sm:items-baseline sm:gap-1">
                  <span className="font-display text-title-sm font-extrabold text-side-a-text">{formatPercent(crowdNow(q), locale)}</span>
                  <span className="text-caption text-ink-2">{chance}</span>
                </span>
              ) : null}
              {/* The whole row opens the question; the arrow says so. */}
              <span className="text-title-sm text-ink-3 transition-transform duration-[var(--cn-duration-fast)] group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden="true">→</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
