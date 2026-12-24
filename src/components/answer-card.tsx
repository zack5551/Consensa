import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatShortDate } from "@/lib/format";
import { callsCloseAt, cardTitle, type Question } from "@/lib/question";
import { CardMeta } from "./card-meta";
import { CrowdLine } from "./crowd-line";
import { InlineCall, type InlineCallCopy, type InlineCallQuestion } from "./inline-call";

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
 * date as a kicker (CardMeta), the short headline (or the exact question), Canada's number and its voters (50% and 0 voters to start), then Yes and No. A tap opens the slider and Save right
 * here (see InlineCall). Laid in a grid, the items' buttons line up at the bottom.
 */
export function AnswerCard({ q, locale, t, topic, chance, call, copy, className = "" }: Props) {
  const href = `/${locale}/q/${q.slug}`;
  return (
    <article className={`flex min-w-0 flex-col gap-3 border-t border-line pt-4 ${className}`}>
      <CardMeta topic={topic} closes={`${t.closes} ${formatShortDate(callsCloseAt(q), locale)}`} />
      <h3 className="m-0 font-headline text-title-sm font-semibold text-balance">
        <Link href={href} className="hover:underline underline-offset-4 active:opacity-70">{cardTitle(q, locale)}</Link>
      </h3>
      <CrowdLine q={q} locale={locale} chance={chance} words={t} />
      <div className="mt-auto">
        <InlineCall q={call} copy={copy} locale={locale} yourCall={t.yourCall} />
      </div>
    </article>
  );
}
