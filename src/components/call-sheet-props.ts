import type { CallSheetProps } from "@/components/call-sheet";
import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { localizedAnswered } from "@/lib/come-back";
import { formatDayHeading } from "@/lib/format";
import { questionState, type Question } from "@/lib/question";
import { siteUrl } from "@/lib/site-url";

/** Everything the call sheet needs from the server: answered questions, the ones still waiting, and its words. */
export function callSheetProps(questions: readonly Question[], locale: Locale, now: Date): CallSheetProps {
  const t = getDictionary(locale);
  const waiting = questions
    .filter((q) => {
      const s = questionState(q, now);
      // A cancelled question is never scored, so it isn't waiting for anything.
      return q.scored && s !== "resolved" && s !== "cancelled";
    })
    .map((q) => ({ slug: q.slug, question: q.question[locale] }));
  const date = formatDayHeading(now.toISOString(), locale, "America/Toronto");
  return {
    items: localizedAnswered(questions, locale, now),
    waiting,
    t: t.callSheet,
    streak: { many: t.today.streak, one: t.today.streakOne, none: t.today.streakNone, hint: t.today.streakHint },
    answers: { yes: t.question.yes, no: t.question.no },
    footer: t.legal.footer,
    dateLabel: date.charAt(0).toLocaleUpperCase() + date.slice(1),
    todayHref: `/${locale}/today`,
    siteUrl: siteUrl(),
    locale,
    now: now.toISOString(),
  };
}
