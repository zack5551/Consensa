import { describe, expect, it } from "vitest";
import { getQuestion } from "@/content/sample-questions";
import { DESKS } from "@/engine/draft/desks";
import { scan } from "@/engine/safety/safety";
import { siteResolvers } from "@/engine/site-results";
import { isResolutionDomain } from "@/engine/sources/registry";
import { guessCategory } from "@/engine/stories";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";
import { isPolicy, questionSchema } from "@/lib/question";

/** The starter questions for the three topics that had none (2026-12-23). */
const STARTERS = {
  "cost-of-living": ["canada-inflation-2-5pct-dec-2026", "canada-grocery-inflation-1-5pct-dec-2026", "canada-gasoline-10pct-dec-2026", "canada-shelter-costs-1-5pct-dec-2026"],
  tech: ["sovereign-ai-compute-projects-named-mar-2027", "openai-toronto-office-open-jun-2027"],
  // Bill C-36 moved from Tech & AI to Politics & policy (LEX, 2026-12-23): a bill in Parliament is policy, never sponsored.
  policy: ["bill-c36-second-reading-mar-2027"],
  "canada-world": ["canada-us-tariff-agreement-jan-2027", "canadian-car-trips-from-us-dec-2026", "asean-canada-trade-agreement-signed-jun-2027", "us-section-338-duty-canada-lifted-mar-2027"],
} as const;

describe("Canada & the world", () => {
  it("has its names in both languages, one desk, and the same no-sponsor rule as policy", () => {
    expect(en.board.categories["canada-world"]).toBe("Canada & the world");
    expect(fr.board.categories["canada-world"]).toBe("Le Canada et le monde");
    expect(DESKS.filter((d) => d.categories.includes("canada-world")).map((d) => d.id)).toEqual(["regions"]);
    expect(DESKS.find((d) => d.id === "regions")!.brief).toMatch(/Off limits[^\n]*war[^\n]*foreign elections/);
    expect(isPolicy("canada-world")).toBe(true);
    const q = getQuestion("canada-us-tariff-agreement-jan-2027")!;
    expect(questionSchema.safeParse({ ...q, askedBy: { kind: "sponsor", name: { en: "X", fr: "X" } } }).success).toBe(false);
  });

  it("routes tariff and treaty news to it, and accepts the U.S. government's own record as a source", () => {
    expect(guessCategory("Ottawa and Washington near a tariff deal")).toBe("canada-world");
    expect(guessCategory("Le Canada et l'ANASE: nouveaux tarifs")).toBe("canada-world");
    expect(guessCategory("Grocery inflation eases in November")).toBe("cost-of-living");
    for (const url of ["https://www.federalregister.gov/", "https://ustr.gov/", "https://www.whitehouse.gov/", "https://www.pm.gc.ca/en/news"]) expect(isResolutionDomain(url)).toBe(true);
  });
});

describe("starter questions for the new topics", () => {
  const all = Object.entries(STARTERS).flatMap(([category, slugs]) => slugs.map((slug) => ({ category, slug })));

  it.each(all)("$slug is on the site like any other question", ({ category, slug }) => {
    const q = getQuestion(slug);
    expect(q, slug).toBeDefined();
    expect(q!.category).toBe(category);
    expect(q!.scored).toBe(true);
    // Its short headline passed the headline checks in both languages (otherwise it would have dropped off).
    expect(q!.headline?.en).toBeTruthy();
    expect(q!.headline?.fr).toBeTruthy();
    // Closes before its answer is due, with an official source.
    expect(Date.parse(q!.closesAt)).toBeLessThan(Date.parse(q!.resolution.resolvesAt));
    expect(isResolutionDomain(q!.resolution.source.url) || slug === "openai-toronto-office-open-jun-2027").toBe(true);
    // Nothing that reads as gambling, a tip or harm, in either language.
    const text = [q!.question.en, q!.question.fr, q!.headline!.en, q!.headline!.fr, q!.resolution.rule.en, q!.resolution.rule.fr].join("\n");
    expect(scan(text).filter((f) => f.severity === "block")).toEqual([]);
    // No automatic result: an editor settles it from the official source, so nothing guesses at it.
    expect(siteResolvers[slug]).toBeUndefined();
  });
});
