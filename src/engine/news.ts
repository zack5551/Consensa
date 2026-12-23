/**
 * The news line under a question (zack, 2026-12-23: read like Canada's top media brand).
 *
 * The writer only writes the one-line summary, in English and French, and says which story item it summarises. The
 * outlet's name, the link and the date are copied from that feed item here, never written by the model, so a link
 * can't be made up. LEX's rules: our own words, the outlet named and linked, dated, no outlet logos, and never a link to
 * a gambling, casino or lottery page. A person approves the line with the question (`toSiteQuestion`).
 */
import lexicon from "@/engine/safety/lexicon.json";
import { scan } from "@/engine/safety/safety";
import { getSource } from "@/engine/sources/registry";
import { NEWS_SUMMARY_MAX, isSports, newsSchema, type Category, type News } from "@/lib/question";
import type { Signal, Story } from "@/engine/types";

const BLOCKED_LINK_WORDS: ReadonlySet<string> = new Set(lexicon.newsLinkBlockedWords.words);

/** What the writer hands back: the summary, and the 1-based number of the story item it describes. */
export interface NewsPick {
  en: string;
  fr: string;
  signal: number;
}

/** False for any link we must never send readers to: not https, or a gambling, casino or lottery page (LEX). */
export function newsUrlAllowed(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  let path = parsed.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape: check the raw path instead.
  }
  const words = `${parsed.hostname} ${path}`.toLowerCase().split(/[^a-z0-9-]+/).flatMap((w) => [w, ...w.split("-")]);
  return !words.some((w) => BLOCKED_LINK_WORDS.has(w));
}

/** The outlet as readers know it: "CBC News · Business" → "CBC News". */
export function outletOf(signal: Pick<Signal, "sourceId">): string | null {
  const name = getSource(signal.sourceId)?.name;
  return name ? (name.split(" · ")[0] ?? name).trim() : null;
}

/**
 * Builds the news line from the writer's pick, or null when it can't be shown: no pick, a trending search or calendar
 * item (not reporting), an unknown outlet, a blocked link, a summary that's too long, or wording any safety rule trips.
 * A missing news line never stops the question: it just goes out without one.
 */
export function newsFrom(story: Pick<Story, "signals">, pick: NewsPick | null | undefined, category: Category): News | null {
  if (!pick) return null;
  const signal = story.signals.slice(0, 12)[pick.signal - 1];
  if (!signal || (signal.kind !== "news" && signal.kind !== "official")) return null;
  const outlet = outletOf(signal);
  if (!outlet || !newsUrlAllowed(signal.url)) return null;
  const summary = { en: pick.en.trim(), fr: pick.fr.trim() };
  if (!summary.en || !summary.fr || summary.en.length > NEWS_SUMMARY_MAX || summary.fr.length > NEWS_SUMMARY_MAX) return null;
  // Every wording rule, review-level ones included (a news line has no editor's note to explain a flag); for hockey
  // and sports, the sportsbook and sports-tip rules "why it moved" text gets too.
  if (scan(`${summary.en}\n${summary.fr}`, undefined, isSports(category) ? ["all", "sports", "explanation"] : ["all"]).length > 0) return null;
  const parsed = newsSchema.safeParse({ summary, outlet, url: signal.url, publishedAt: signal.publishedAt });
  return parsed.success ? parsed.data : null;
}
