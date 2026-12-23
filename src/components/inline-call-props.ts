import type { InlineCallCopy, InlineCallQuestion } from "./inline-call";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { crowdNow, eventStart, hasCrowd, isSports, type Question, type QuestionState } from "@/lib/question";

/** The words every card's call shares, from the dictionary. */
export function inlineCallCopy(t: Dictionary): InlineCallCopy {
  return {
    t: t.call,
    legal: { guestNote: t.legal.guestNote, termsLink: t.legal.termsLink, disclaimerLink: t.legal.disclaimerLink },
    canadaSays: t.question.canadaSays,
    sides: { yes: t.question.yes, no: t.question.no },
    answerLabel: t.today.answerLabel,
  };
}

/** One question's numbers for the card's call. The card already shows when calls close, so the panel doesn't repeat it. */
export function inlineCallQuestion(q: Question, state: QuestionState, locale: Locale, t: Dictionary): InlineCallQuestion {
  return {
    slug: q.slug,
    question: q.question[locale],
    crowd: crowdNow(q),
    crowdShown: hasCrowd(q),
    calls: q.forecasters,
    fewCalls: q.fewCalls,
    state,
    startsAt: isSports(q.category) ? eventStart(q) : undefined,
    scored: q.scored,
    regions: { values: q.provinces, hidden: q.hiddenProvinces, names: t.province.names, live: q.hiddenProvinces !== undefined },
  };
}
