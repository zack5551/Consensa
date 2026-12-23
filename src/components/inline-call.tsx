"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import type { Side } from "@/lib/call-side";
import type { Province, QuestionState } from "@/lib/question";
import { fill } from "@/lib/text";
import { YourCallBadge } from "./your-call-badge";

// The call panel's code loads on the first tap, so the front page and Today stay light (perf budget: 150 kB).
const CallPanel = dynamic(
  () => import("./call-panel").then((m) => m.CallPanel),
  { ssr: false, loading: () => null },
);

/** What every card on a page shares: the words, in the page's language. */
export type InlineCallCopy = {
  t: Dictionary["call"];
  legal: Pick<
    Dictionary["legal"],
    "guestNote" | "termsLink" | "disclaimerLink"
  >;
  canadaSays: string;
  sides: Record<Side, string>;
  /** "Answer {side}: {question}", for screen readers. */
  answerLabel: string;
};

/** One question's numbers, as the call panel needs them. */
export type InlineCallQuestion = {
  slug: string;
  question: string;
  crowd: number;
  crowdShown: boolean;
  calls: number;
  fewCalls?: true;
  state: QuestionState;
  startsAt?: string;
  scored: boolean;
  regions: {
    values: Record<Province, number>;
    hidden?: readonly Province[];
    names: Record<Province, string>;
    live?: boolean;
  };
};

type Props = {
  q: InlineCallQuestion;
  copy: InlineCallCopy;
  locale: Locale;
  size?: "md" | "lg";
  /** "Your call: {value}", shown above the answers once you've called it, and hidden while the panel is open (it says it there). */
  yourCall?: string;
};

const tone = {
  yes: "bg-side-a-soft text-side-a-text hover:border-side-a",
  no: "bg-side-b-soft text-side-b-text hover:border-side-b",
} as const satisfies Record<Side, string>;

/**
 * Yes and No on a card. A tap opens the "how sure are you?" slider and Save right there, using the question page's
 * own call panel, so saving, scoring and every note and message are the same. Without JavaScript the two answers are
 * plain links to the question page with that side chosen. Tapping the question itself still opens its page.
 */
export function InlineCall({ q, copy, locale, size = "md", yourCall }: Props) {
  const [side, setSide] = useState<Side | null>(null);
  if (side !== null) {
    return (
      <CallPanel
        inline
        initialSide={side}
        slug={q.slug}
        crowd={q.crowd}
        crowdShown={q.crowdShown}
        calls={q.calls}
        fewCalls={q.fewCalls}
        state={q.state}
        startsAt={q.startsAt}
        scored={q.scored}
        regions={q.regions}
        locale={locale}
        t={copy.t}
        legal={copy.legal}
        canadaSays={copy.canadaSays}
        sides={copy.sides}
      />
    );
  }
  return (
    <div className="grid gap-3">
      {yourCall && (
        <YourCallBadge slug={q.slug} template={yourCall} format={locale} />
      )}
      <div className={`grid grid-cols-2 ${size === "lg" ? "gap-3" : "gap-2"}`}>
        {(["yes", "no"] as const).map((s) => (
          <Link
            key={s}
            href={`/${locale}/q/${q.slug}?call=${s}`}
            aria-label={fill(copy.answerLabel, {
              side: copy.sides[s],
              question: q.question,
            })}
            onClick={(e) => {
              // Open the slider here instead of the question page (a new tab or window still opens the page).
              if (
                e.metaKey ||
                e.ctrlKey ||
                e.shiftKey ||
                e.altKey ||
                e.button !== 0
              )
                return;
              e.preventDefault();
              setSide(s);
            }}
            className={`flex items-center justify-center rounded-control border-2 border-transparent font-display font-extrabold press ${size === "lg" ? "min-h-13 text-title-sm" : "min-h-12 text-title-sm"} ${tone[s]}`}
          >
            {copy.sides[s]}
          </Link>
        ))}
      </div>
    </div>
  );
}
