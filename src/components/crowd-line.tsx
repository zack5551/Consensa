import type { Locale } from "@/i18n/config";
import { formatPercent, formatVoters } from "@/lib/format";
import { crowdNow, type Question } from "@/lib/question";
import { fill } from "@/lib/text";

/**
 * Canada's number and how many people are behind it, always shown (zack, 2026-12-24): a new question reads
 * "50% chance · 0 voters". Under MIN_CROWD calls the number stays at the 50% start, so it never gives away a call.
 */
type VoterWords = { voters: string; votersOne: string };

/** One line for a card or a row: "50% chance · 0 voters". */
export function CrowdLine({ q, locale, chance, words, className = "" }: { q: Question; locale: Locale; chance: string; words: VoterWords; className?: string }) {
  return (
    <p className={`m-0 text-body-sm tabular ${className}`}>
      <span className="font-bold text-side-a-text">{fill(chance, { value: formatPercent(crowdNow(q), locale) })}</span>
      <span className="text-ink-2">{` · ${formatVoters(q, locale, words)}`}</span>
    </p>
  );
}

/** The lead story's big number: "50% chance · CANsensus says · 0 voters". */
export function CrowdHeadline({ q, locale, chance, canadaSays, words }: { q: Question; locale: Locale; chance: string; canadaSays: string; words: VoterWords }) {
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-x-2">
      <span className="font-display text-stat font-extrabold leading-none tracking-tight text-side-a-text tabular">{formatPercent(crowdNow(q), locale)}</span>
      <span className="text-body font-semibold text-ink-2">
        {chance} · {canadaSays} · <span className="tabular">{formatVoters(q, locale, words)}</span>
      </span>
    </p>
  );
}
