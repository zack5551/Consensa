import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { formatCallCount } from "@/lib/format";
import { fill } from "@/lib/text";

/**
 * LEX's short result line (2026-12-19) for small surfaces: share cards and the embed. It names CANsensus, says the
 * number is a crowd forecast and not a scientific poll, and gives the call count once the crowd is shown.
 */
export function crowdLine(q: { forecasters: number; fewCalls?: true }, showsCrowd: boolean, legal: Pick<Dictionary["legal"], "forecastCompact" | "forecastShort">, locale: Locale): string {
  return showsCrowd && q.forecasters > 0 ? fill(legal.forecastCompact, { n: formatCallCount(q, locale) }) : legal.forecastShort;
}
