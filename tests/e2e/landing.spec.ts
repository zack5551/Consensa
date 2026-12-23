import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const locale of ["en", "fr"] as const) {
  test(`landing in ${locale}: one h1, the no-value label, no accessibility violations`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "en" ? "What Canada thinks happens next." : "Ce que le Canada prévoit.");
    await expect(page.getByRole("main")).toContainText(locale === "en" ? "Free to play. No cash value. No purchase necessary." : "Gratuit. Aucune valeur monétaire. Aucun achat requis.");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test("the main action goes to today's five", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "Make today’s five calls" }).click();
  await expect(page).toHaveURL(/\/en\/today$/);
});

test("the live question opens its page, and FAQ answers expand", async ({ page }) => {
  await page.goto("/fr");
  await page.getByText("Y a-t-il des prix à gagner?").click();
  await expect(page.getByText(/aucune valeur monétaire et ne s’échangent/)).toBeVisible();
  // The lead is the hottest open question (see src/lib/heat.ts), so the test doesn't name it.
  await page.getByRole("main").getByRole("heading", { level: 2 }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/fr\/q\//);
});

test("How it works in the footer jumps to the section", async ({ page }) => {
  await page.goto("/en/privacy");
  await page.getByRole("contentinfo").getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/\/en#how$/);
  await expect(page.getByRole("heading", { name: "How it works" })).toBeInViewport();
});

test("the lead story and the small row each flip with their own arrows", async ({ page }) => {
  await page.goto("/en");
  const [lead, row] = [page.locator("section[aria-roledescription=carousel]").nth(0), page.locator("section[aria-roledescription=carousel]").nth(1)];
  await lead.getByRole("button", { name: "2 of 5" }).click();
  await expect(lead.getByRole("button", { name: "2 of 5" })).toHaveAttribute("aria-current", "true");
  await expect(row.getByRole("button", { name: "Previous" })).toBeDisabled();
  await row.getByRole("button", { name: "Next" }).click();
  await expect(row.getByRole("button", { name: "Previous" })).toBeEnabled();
});

test("the topic row lists topics first, then board views that open on their filter, without widening the page", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/en");
  const row = page.getByRole("navigation", { name: "Topics" });
  const labels = await row.getByRole("link").allTextContents();
  expect(labels[0]).toBe("Top questions");
  const closing = labels.indexOf("Closing soon");
  if (closing >= 0) {
    expect(closing).toBeGreaterThan(1);
    await expect(row.getByRole("link", { name: "Closing soon" })).toHaveAttribute("href", "/en/board?show=closingSoon");
  }
  expect(labels).not.toContain("Trending");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("topic sections never repeat a question already on the page", async ({ page }) => {
  await page.goto("/en");
  const { inSections, elsewhere } = await page.evaluate(() => {
    const slug = (a: Element) => a.getAttribute("href")!.split("/q/")[1]!.split("?")[0]!;
    const all = [...document.querySelectorAll("main a[href*='/q/']")];
    const inSec = (a: Element) => a.closest("section[aria-labelledby^='sec-']");
    const perSection = [...document.querySelectorAll("main section[aria-labelledby^='sec-']")].map((s) => [...new Set([...s.querySelectorAll("a[href*='/q/']")].map(slug))]);
    return { inSections: perSection.flat(), elsewhere: [...new Set(all.filter((a) => !inSec(a)).map(slug))] };
  });
  expect(new Set(inSections).size).toBe(inSections.length);
  expect(inSections.filter((s) => elsewhere.includes(s))).toEqual([]);
});
