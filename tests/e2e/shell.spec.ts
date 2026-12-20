import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();

for (const locale of ["en", "fr"] as const) {
  for (const path of ["privacy", "terms", "disclaimer"]) {
    test(`${path} summary renders in ${locale} with the shell and no accessibility violations`, async ({ page }) => {
      await page.goto(`/${locale}/${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toContainText(locale === "en" ? "Free · No money · No prizes · 18+" : "Gratuit · Sans argent · Sans prix à gagner");
      const results = await axe(page);
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test(`the disclaimer is one click from the footer and the Terms in ${locale}`, async ({ page }) => {
    await page.goto(`/${locale}/terms`);
    const name = locale === "en" ? "Disclaimer" : "Avis de non-responsabilité";
    await expect(page.getByRole("main").getByRole("link", { name })).toHaveAttribute("href", `/${locale}/disclaimer`);
    await page.getByRole("contentinfo").getByRole("link", { name }).click();
    await expect(page).toHaveURL(`/${locale}/disclaimer`);
    await expect(page.getByRole("main")).toContainText(locale === "en" ? "not a scientific poll" : "pas un sondage scientifique");
  });

  test(`the "Contact us" link on a blocked call lands on the privacy contact in ${locale}`, async ({ page }) => {
    await page.goto(`/${locale}/privacy#contact`);
    await expect(page.locator("#contact")).toBeVisible();
    await expect(page.locator("#contact")).toContainText(locale === "en" ? "privacy officer" : "responsable");
  });

  test(`unknown paths get a real 404 and the branded page in ${locale}`, async ({ page }) => {
    const response = await page.goto(`/${locale}/this-does-not-exist`);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "en" ? "This page didn’t happen." : "Cette page est introuvable.");
  });
}

test("phones get the bottom tab bar, desktops get the header nav", async ({ page, isMobile }) => {
  await page.goto("/fr/privacy");
  const tabs = page.getByRole("navigation", { name: "Sections" });
  const header = page.getByRole("navigation", { name: "Principal" });
  if (isMobile) {
    await expect(tabs).toBeVisible();
    await expect(header).toBeHidden();
    await expect(tabs.getByRole("link", { name: "Classement" })).toHaveAttribute("href", "/fr/leaderboard");
  } else {
    await expect(header).toBeVisible();
    await expect(tabs).toBeHidden();
  }
});

test("the theme button cycles device → light → dark and remembers it", async ({ page }) => {
  await page.goto("/en/terms");
  const toggle = page.getByRole("button", { name: /^Theme:/ });
  await expect(toggle).toHaveAccessibleName("Theme: Match device");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a returning signed-in person gets the welcome-back reminder once per visit, never on sign-in", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.evaluate(() => window.localStorage.setItem("consensa:profile", JSON.stringify({ region: "ON", email: "sam@example.ca" })));
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/en/board");
  const dialog = page.getByRole("dialog", { name: "Welcome back" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("not scientific polls");
  await expect(dialog.getByRole("button", { name: "Got it" })).toBeFocused();
  expect((await axe(page)).violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  await dialog.getByRole("button", { name: "Got it" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/en/today");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
