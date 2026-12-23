import { describe, expect, it } from "vitest";
import { editorial } from "@/content/editorial";
import { sampleQuestions, withEditorial } from "@/content/sample-questions";
import { isResolutionDomain } from "@/engine/sources/registry";

// A corrected source and rule (zack's approval) must name an official source and keep the stored rule's meaning.
describe("editors' source corrections", () => {
  for (const [slug, note] of Object.entries(editorial)) {
    const fix = note.resolution;
    if (!fix) continue;
    it(`${slug} cites an official https source, in EN and FR`, () => {
      expect(fix.source.url.startsWith("https://")).toBe(true);
      expect(isResolutionDomain(fix.source.url)).toBe(true);
      expect(fix.source.name.en && fix.source.name.fr && fix.rule.en && fix.rule.fr).toBeTruthy();
      expect(fix.rule).not.toEqual(fix.replaces);
    });
  }
});

describe("withEditorial source corrections", () => {
  const slug = "atletico-ottawa-beat-monterrey-first-leg-feb-2027";
  const note = editorial[slug]!;
  const base = { ...sampleQuestions[0]!, slug, question: note.question! };
  const stored = { ...base, resolution: { ...base.resolution, source: { name: { en: "Canadian Premier League (official match results)", fr: "Première ligue canadienne (résultats officiels)" }, url: "https://canpl.ca/" }, rule: note.resolution!.replaces } };

  it("swaps in CONCACAF while the stored rule still names the old source", () => {
    const q = withEditorial(stored);
    expect(q.resolution.source.url).toBe("https://www.concacaf.com/competitions/champions-cup");
    expect(q.resolution.source.name.fr).toBe("CONCACAF (résultats officiels)");
    expect(q.resolution.rule.en).toMatch(/published by CONCACAF\./);
    expect(q.resolution.rule.fr).toMatch(/publié par la CONCACAF\./);
    expect(q.resolution.resolvesAt).toBe(stored.resolution.resolvesAt);
  });

  it("leaves a rule that was changed since alone", () => {
    const edited = { ...stored, resolution: { ...stored.resolution, rule: { en: "Another rule.", fr: "Une autre règle." } } };
    expect(withEditorial(edited).resolution).toEqual(edited.resolution);
  });
});
