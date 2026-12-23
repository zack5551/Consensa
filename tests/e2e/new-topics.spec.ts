import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The starter questions for Cost of living, Tech & AI and Canada & the world (2026-12-23). zack: they must work the
 * same as every other question, so each one goes through the same screens in both languages.
 */
const starters = {
  "canada-inflation-2-5pct-dec-2026": { en: "Will Canada’s inflation rate be 2.5% or higher in December 2026?", topic: { en: "Cost of living", fr: "Coût de la vie" } },
  "canada-grocery-inflation-1-5pct-dec-2026": { en: "Will groceries cost at least 1.5% more in December 2026 than a year earlier?", topic: { en: "Cost of living", fr: "Coût de la vie" } },
  "canada-gasoline-10pct-dec-2026": { en: "Will gasoline cost at least 10% more in December 2026 than a year earlier?", topic: { en: "Cost of living", fr: "Coût de la vie" } },
  "canada-shelter-costs-1-5pct-dec-2026": { en: "Will shelter costs in Canada rise 1.5% or more over the year to December 2026?", topic: { en: "Cost of living", fr: "Coût de la vie" } },
  "bill-c36-second-reading-mar-2027": { en: "Will Bill C-36, the federal privacy bill, pass second reading in the House of Commons by March 31, 2027?", topic: { en: "Politics & policy", fr: "Politique" } },
  "sovereign-ai-compute-projects-named-mar-2027": { en: "Will Ottawa name the first projects chosen under its AI Sovereign Compute Infrastructure Program by March 31, 2027?", topic: { en: "Tech & AI", fr: "Techno et IA" } },
  "openai-toronto-office-open-jun-2027": { en: "Will OpenAI open its office in Toronto by June 30, 2027?", topic: { en: "Tech & AI", fr: "Techno et IA" } },
  "canada-us-tariff-agreement-jan-2027": { en: "Will Canada and the United States announce an agreement on U.S. tariffs by January 31, 2027?", topic: { en: "Canada & the world", fr: "Le Canada et le monde" } },
  "canadian-car-trips-from-us-dec-2026": { en: "Will Canadian residents make more return trips by car from the U.S. in December 2026 than in December 2025?", topic: { en: "Canada & the world", fr: "Le Canada et le monde" } },
  "asean-canada-trade-agreement-signed-jun-2027": { en: "Will Canada and the ASEAN countries sign the ASEAN–Canada Free Trade Agreement by June 30, 2027?", topic: { en: "Canada & the world", fr: "Le Canada et le monde" } },
  "us-section-338-duty-canada-lifted-mar-2027": { en: "Will the United States remove its 50% Section 338 duty on Canadian goods, or lower it, by March 31, 2027?", topic: { en: "Canada & the world", fr: "Le Canada et le monde" } },
} as const;

const callKey = (slug: string) => `consensa:call:${slug}`;
const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => `${v.id}: ${v.help}`);

for (const [slug, q] of Object.entries(starters)) {
  for (const locale of ["en", "fr"] as const) {
    test(`${slug} (${locale}): question page, rule and source, Yes/No with how sure, saved call, share card`, async ({ page, request }) => {
      await page.goto(`/${locale}/q/${slug}`);
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toBeVisible();
      if (locale === "en") await expect(h1).toHaveText(q.en);
      await expect(page.getByText(locale === "en" ? "Free to play. No cash value. No purchase necessary." : "Gratuit. Aucune valeur monétaire. Aucun achat requis.").first()).toBeVisible();
      // How it settles: the rule and a link to its official source.
      const settles = page.getByRole("region", { name: locale === "en" ? "How this resolves" : "Comment elle sera résolue" });
      await expect(settles.getByText(locale === "en" ? /Resolves YES if/ : /Résolue OUI si/).first()).toBeAttached();
      await expect(settles.getByRole("link").first()).toBeAttached();

      // Two answers, then how sure, then save: the same panel as every question.
      const yes = page.getByRole("button", { name: locale === "en" ? "Yes" : "Oui", exact: true }).first();
      await expect(page.getByRole("slider").first()).toBeDisabled();
      await yes.click();
      await expect(yes).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("slider").first().fill("60");
      await page.getByRole("button", { name: locale === "en" ? "Save my call" : "Enregistrer ma prévision" }).first().click();
      expect(await page.evaluate((key) => window.localStorage.getItem(key), callKey(slug))).toBe("60");
      expect(await axe(page)).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      // The share card renders for it.
      const card = await request.get(`/${locale}/q/${slug}/opengraph-image`);
      expect(card.status()).toBe(200);
      expect(card.headers()["content-type"]).toBe("image/png");
    });
  }
}

test("Canada & the world has its own topic page in both languages, listing its questions", async ({ page }) => {
  await page.goto("/en/browse/canada-world");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Canada & the world/);
  await expect(page.getByRole("link", { name: /tariff agreement|U\.S\. tariffs/ }).first()).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.goto("/fr/browse/canada-world");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Le Canada et le monde/);
});

test("the Board's topic filter offers Canada & the world", async ({ page }) => {
  await page.goto("/en/board");
  await page.getByRole("button", { name: "Canada & the world" }).click();
  await expect(page.getByRole("link", { name: /tariff/i }).first()).toBeVisible();
});
