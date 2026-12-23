import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatPercent, formatShortDate } from "@/lib/format";
import { fill } from "@/lib/text";
import { callsCloseAt, crowdNow, hasCrowd, type Question } from "@/lib/question";
import { InlineCall, type InlineCallCopy, type InlineCallQuestion } from "./inline-call";
import { YourCallBadge } from "./your-call-badge";

type Props = {
  q: Question;
  locale: Locale;
  t: Dictionary["question"];
  /** The topic's name, e.g. "Culture". */
  topic: string;
  /** "{value} chance". */
  chance: string;
  /** The question's numbers and the shared words for answering on the card. */
  call: InlineCallQuestion;
  copy: InlineCallCopy;
  className?: string;
};

/**
 * A medium item you can answer from where it sits, news style: a hairline on top instead of a card, the topic and close
 * date as a kicker, the question, the crowd once there is one, then Yes and No. A tap opens the slider and Save right
 * here (see InlineCall). Laid in a grid, the items' buttons line up at the bottom.
 */
export function AnswerCard({ q, locale, t, topic, chance, call, copy, className = "" }: Props) {
  const href = `/${locale}/q/${q.slug}`;
  return (
    <article className={`flex min-w-0 flex-col gap-3 border-t border-line pt-4 ${className}`}>
      <p className="m-0 text-caption font-bold uppercase tracking-widest text-ink-2">
        {topic} <span aria-hidden="true">·</span> <span className="font-semibold normal-case tracking-normal">{t.closes} {formatShortDate(callsCloseAt(q), locale)}</span>
      </p>
      <h3 className="m-0 font-display text-title-sm font-bold text-balance">
        <Link href={href} className="hover:underline underline-offset-4 active:opacity-70">{q.question[locale]}</Link>
      </h3>
      {hasCrowd(q) && <p className="m-0 text-body-sm font-bold text-side-a-text">{fill(chance, { value: formatPercent(crowdNow(q), locale) })}</p>}
      <YourCallBadge slug={q.slug} template={t.yourCall} format={locale} />
      <div className="mt-auto">
        <InlineCall q={call} copy={copy} locale={locale} />
      </div>
    </article>
  );
}
