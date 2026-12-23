import { describe, expect, it } from "vitest";
import { editorial } from "@/content/editorial";
import { sampleQuestions } from "@/content/sample-questions";
import { headlineLanguageProblems, headlineProblems } from "@/lib/headline";
import { cardTitle } from "@/lib/question";

// Hand-written headlines go through the same gate as drafted ones (AEGIS, 2026-12-23): no way around it in code.
describe("editors' headlines pass the headline checks", () => {
  for (const [slug, note] of Object.entries(editorial)) {
    if (!note.headline) continue;
    it(slug, () => {
      expect(note.question, "a headline needs the exact question it was written for").toBeDefined();
      expect(headlineProblems(note.headline!, note.question!)).toEqual([]);
    });
  }
});

describe("headline checks", () => {
  const q = "Will Montréal-Trudeau airport record 20 cm of snow or more from Jan. 1 to Jan. 15, 2027?";
  it("accepts a shorter question with the same numbers and places", () => {
    expect(headlineLanguageProblems("Will Montréal get 20 cm of snow or more, Jan. 1–15, 2027?", q)).toEqual([]);
  });
  it("refuses a number, year or name the question doesn't have", () => {
    expect(headlineLanguageProblems("Will Montréal get 25 cm of snow or more by Jan. 15?", q).join()).toMatch(/25/);
    expect(headlineLanguageProblems("Will Montréal get 20 cm of snow or more in 2028?", q).join()).toMatch(/2028/);
    expect(headlineLanguageProblems("Will Quebec get 20 cm of snow or more by Jan. 15?", q).join()).toMatch(/Quebec/);
  });
  it("refuses a statement, a long line, links, emoji and words that lean toward an answer", () => {
    expect(headlineLanguageProblems("Montréal gets 20 cm of snow", q).join()).toMatch(/not a question/);
    expect(headlineLanguageProblems(`Will Montréal get 20 cm of snow or more${" really".repeat(5)}?`, q).join()).toMatch(/longer/);
    expect(headlineLanguageProblems("Will Montréal get 20 cm? www.example.com?", q).join()).toMatch(/link/);
    expect(headlineLanguageProblems("Will Montréal get 20 cm of snow or more ❄️?", q).join()).toMatch(/emoji/);
    expect(headlineLanguageProblems("Will Montréal likely get 20 cm of snow or more?", q).join()).toMatch(/leans/);
    expect(headlineLanguageProblems("Montréal devrait-il recevoir 20 cm de neige?", "Montréal recevra-t-il 20 cm de neige ou plus?").join()).toMatch(/leans/);
  });
  it("matches French numbers written the French way", () => {
    expect(headlineLanguageProblems("Le dollar sera-t-il sous 1,37 $?", "Le dollar américain sera-t-il inférieur à 1,37 dollar canadien le 31 décembre?")).toEqual([]);
  });
  it("lets French run longer than English", () => {
    const fr = "Eurovision : le Canada aura-t-il son artiste d’ici le 28 février 2027?";
    expect(headlineLanguageProblems(fr, "Le Canada aura-t-il dévoilé son artiste pour l’Eurovision 2027 d’ici le 28 février 2027?", 72)).toEqual([]);
  });
  it("falls back to the exact question in both languages when one fails", () => {
    expect(headlineProblems({ en: "Will Montréal get 20 cm of snow or more?", fr: "Montréal aura-t-il 30 cm?" }, { en: q, fr: "Montréal recevra-t-il 20 cm de neige ou plus?" }).length).toBeGreaterThan(0);
  });
});

describe("cards use the headline, the question page the exact question", () => {
  it("shows the exact question when there is no headline", () => {
    const q = sampleQuestions[0]!;
    expect(cardTitle({ ...q, headline: undefined }, "en")).toBe(q.question.en.replace(/(\d) (?=cm)/g, "$1\u00a0"));
    expect(cardTitle({ ...q, headline: { en: "Short?", fr: "Court?" } }, "fr")).toBe("Court?");
  });
});

describe("cardTitle number joins", () => {
  it("keeps a number on the same line as its unit", () => {
    const q = { question: { en: "Will Montréal get 20 cm of snow?", fr: "20 cm de neige?" } };
    expect(cardTitle(q, "en")).toBe("Will Montréal get 20\u00a0cm of snow?");
    expect(cardTitle(q, "fr")).toBe("20\u00a0cm de neige?");
  });
});
