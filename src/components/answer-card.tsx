import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { fill } from "@/lib/text";
import type { Question, QuestionState } from "@/lib/question";
import { QuestionCard } from "./question-card";

type Props = {
  q: Question;
  locale: Locale;
  t: Dictionary["question"];
  states: Dictionary["states"];
  state: QuestionState;
  /** "Answer {side}: {question}", for screen readers. */
  answerLabel: string;
};

/** A medium card you can answer from where it sits: Yes and No open the question with that side already chosen. */
export function AnswerCard({ q, locale, t, states, state, answerLabel }: Props) {
  const href = `/${locale}/q/${q.slug}`;
  return (
    <QuestionCard q={q} locale={locale} t={t} states={states} state={state} href={href} action={false} compact>
      <div className="relative z-10 grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((s) => (
          <Link
            key={s}
            href={`${href}?call=${s}`}
            aria-label={fill(answerLabel, { side: t[s], question: q.question[locale] })}
            className={`flex min-h-12 items-center justify-center rounded-control font-display text-title-sm font-extrabold press ${s === "yes" ? "bg-side-a-soft text-side-a-text hover:bg-side-a hover:text-paper" : "bg-side-b-soft text-side-b-text hover:bg-side-b hover:text-paper"}`}
          >
            {t[s]}
          </Link>
        ))}
      </div>
    </QuestionCard>
  );
}
