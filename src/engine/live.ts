/**
 * Turns a published queue item into the site's question shape, so the build can show it next to the samples.
 *
 * The crowd fields start empty: no forecasters and a flat 50% line. Real crowd numbers need calls stored on the
 * server (accounts, M2), which is why showing live questions on the site is a separate switch
 * (`CONSENSA_LIVE_QUESTIONS=1`, read by scripts/pull-live-questions.mjs) that stays off until then.
 */
import { toResult } from "@/engine/resolve/policy";
import type { QueueItem, ResolutionRecord } from "@/engine/types";
import { AUTO_EDITOR } from "@/engine/pipeline";
import { isPolicy, provinces, questionSchema, type Province, type Question } from "@/lib/question";

/**
 * True when a person approved this item. The news line is AI-written text about the news, so like "why it moved" it
 * needs a person (coordinator, 2026-12-23: the editor's approval step stays as it is); the automatic approver can put
 * the question live, but its news line waits for an editor.
 */
export function personApproved(item: QueueItem): boolean {
  const approval = item.history.findLast((h) => h.to === "approved");
  return approval !== undefined && approval.actor !== AUTO_EDITOR && approval.actor !== "engine";
}

const EVEN = 50;

export function toSiteQuestion(item: QueueItem, record?: ResolutionRecord): Question {
  const { draft } = item;
  const result = record ? toResult(record) : null;
  return questionSchema.parse({
    slug: draft.slug,
    category: draft.category,
    question: draft.question,
    scored: draft.scored,
    closesAt: draft.closesAt,
    ...(draft.startsAt ? { startsAt: draft.startsAt } : {}),
    forecasters: 0,
    history: [EVEN, EVEN],
    provinces: Object.fromEntries(provinces.map((p) => [p, EVEN])) as Record<Province, number>,
    events: [],
    resolution: { ...draft.resolution, ...(result ? { result } : {}) },
    ...(draft.news && personApproved(item) ? { news: draft.news } : {}),
    // A policy question is political: never sponsored and never in sponsor numbers.
    ...(isPolicy(draft.category) ? { political: true } : {}),
    // How the board ranks and tags it. publishedAt is when it went live (the "published" step in its history).
    ...(item.spotlight
      ? { spotlight: { ...item.spotlight, publishedAt: item.history.findLast((h) => h.to === "published")?.at ?? item.createdAt } }
      : {}),
  });
}
