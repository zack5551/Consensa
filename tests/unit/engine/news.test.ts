import { describe, expect, it } from "vitest";
import { DESKS } from "@/engine/draft/desks";
import { toDraft, type LlmOutput } from "@/engine/draft/claude";
import { SYSTEM_PROMPT, userMessage } from "@/engine/draft/prompt";
import { toSiteQuestion } from "@/engine/live";
import { newsFrom, newsUrlAllowed, outletOf } from "@/engine/news";
import { AUTO_EDITOR } from "@/engine/pipeline";
import { approve, publish } from "@/engine/review";
import type { QueueItem } from "@/engine/types";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";
import { categories, NEWS_SUMMARY_MAX } from "@/lib/question";
import { goodDraft, NOW, signal, story } from "./helpers";

const cbc = signal({ title: "Grocery inflation eases", sourceId: "cbc-business", url: "https://www.cbc.ca/news/business/grocery-inflation-1.7000000", publishedAt: "2026-11-05T14:00:00Z" });
const rc = signal({ title: "L’inflation ralentit", sourceId: "rc-economie", lang: "fr", url: "https://ici.radio-canada.ca/nouvelle/2100000/inflation", publishedAt: "2026-11-05T15:00:00Z" });
const trend = signal({ title: "groceries", sourceId: "google-trends-ca", kind: "trend", url: "https://trends.google.com/trending?geo=CA" });
const s = story([cbc, rc, trend]);
const pick = { en: "Food inflation slowed to 3.1% in October, its smallest rise this year, Statistics Canada said.", fr: "L’inflation alimentaire a ralenti à 3,1 % en octobre, sa plus faible hausse de l’année.", signal: 1 };

describe("the news line", () => {
  it("copies the outlet, link and date from the feed item the writer named, never from the model", () => {
    expect(newsFrom(s, pick, "cost-of-living")).toEqual({
      summary: { en: pick.en, fr: pick.fr },
      outlet: "CBC News",
      url: cbc.url,
      publishedAt: cbc.publishedAt,
    });
    expect(newsFrom(s, { ...pick, signal: 2 }, "cost-of-living")?.outlet).toBe("Radio-Canada");
    expect(outletOf({ sourceId: "globe-business" })).toBe("The Globe and Mail");
  });

  it("is dropped, never the question, when it can't be shown", () => {
    expect(newsFrom(s, null, "economy")).toBeNull();
    expect(newsFrom(s, { ...pick, signal: 9 }, "economy")).toBeNull(); // no such item
    expect(newsFrom(s, { ...pick, signal: 3 }, "economy")).toBeNull(); // a trending search isn't reporting
    expect(newsFrom(story([signal({ title: "x", sourceId: "unknown-feed" })]), pick, "economy")).toBeNull(); // unknown outlet
    expect(newsFrom(s, { ...pick, en: "x".repeat(NEWS_SUMMARY_MAX + 1) }, "economy")).toBeNull();
    expect(newsFrom(s, { ...pick, en: "Should you call yes? It looks like a sure thing." }, "economy")).toBeNull(); // a tip
  });

  it("never links a gambling, casino or lottery page (LEX)", () => {
    expect(newsUrlAllowed("https://www.cbc.ca/sports/hockey/nhl/oilers-1.7000000")).toBe(true);
    for (const bad of ["http://www.cbc.ca/news/x", "https://www.example.ca/sports/betting/oilers", "https://www.example.ca/odds-tonight", "https://casino.example.ca/", "https://www.example.ca/loterie/resultats", "not a url"]) {
      expect(newsUrlAllowed(bad), bad).toBe(false);
    }
    const blocked = story([signal({ title: "x", sourceId: "cbc-sports", url: "https://www.cbc.ca/sports/betting/x" })]);
    expect(newsFrom(blocked, { ...pick, signal: 1 }, "hockey")).toBeNull();
  });

  it("comes through toDraft with the story, and the prompt numbers each story item for it", () => {
    const d = goodDraft({ category: "cost-of-living" });
    const nulls = { decisionDate: null, direction: null, vectorId: 2062815, refPeriod: "2026-11", comparator: ">=" as const, threshold: 7, unit: "%", climateId: null, element: null, aggregate: null, from: null, to: null, check: null };
    const out: LlmOutput = { decision: "draft", reason: "r", draft: { ...d, startsAt: null, season: null, news: pick, resolver: { ...nulls, kind: "statcan-vector" } } };
    const r = toDraft(out, s);
    expect(r.ok && r.draft.news?.outlet).toBe("CBC News");
    const without = toDraft(out);
    expect(without.ok && without.draft.news).toBeUndefined();
    expect(userMessage(s, NOW, [], [])).toContain("- #1 [en, news]");
    expect(SYSTEM_PROMPT).toContain("- news:");
    expect(SYSTEM_PROMPT).toContain(categories.join(", "));
  });

  it("shows on the site only once a person approved the question; the automatic approver puts it live without it", () => {
    const news = newsFrom(s, pick, "cost-of-living")!;
    const item: QueueItem = { id: "i1", storyId: "s1", draft: goodDraft({ category: "cost-of-living", news }), flags: [], provenance: [], priority: 50, status: "pending", history: [], drafter: "w", createdAt: NOW.toISOString() };
    const byPerson = toSiteQuestion(publish(approve(item, "zack", NOW), NOW));
    expect(byPerson.news).toEqual(news);
    const byMachine = toSiteQuestion(publish(approve(item, AUTO_EDITOR, NOW), NOW));
    expect(byMachine.news).toBeUndefined();
  });

  it("marks a policy question political, so it is never sponsored", () => {
    const item: QueueItem = { id: "i2", storyId: "s2", draft: goodDraft({ category: "policy" }), flags: [], provenance: [], priority: 50, status: "pending", history: [], drafter: "w", createdAt: NOW.toISOString() };
    expect(toSiteQuestion(publish(approve(item, "zack", NOW), NOW)).political).toBe(true);
  });
});

describe("the topics", () => {
  it("each have an EN and FR name and description, and a writing desk", () => {
    for (const c of categories) {
      expect(en.board.categories[c], c).toBeTruthy();
      expect(fr.board.categories[c], c).toBeTruthy();
      expect(en.browse.topics[c], c).toBeTruthy();
      expect(fr.browse.topics[c], c).toBeTruthy();
      expect(DESKS.filter((d) => d.categories.includes(c)), c).toHaveLength(1);
    }
  });

  it("follow LEX's names: “Cost of living”, never a word for what things cost", () => {
    expect(en.board.categories["cost-of-living"]).toBe("Cost of living");
    expect(fr.board.categories["cost-of-living"]).toBe("Coût de la vie");
    expect(Object.values(en.board.categories).join(" ")).not.toMatch(/\bprices?\b/i);
  });
});
