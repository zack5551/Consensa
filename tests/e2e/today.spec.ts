import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

for (const locale of ["en", "fr"] as const) {
  test(`today's five in ${locale}: five cards, no accessibility violations, no sideways scroll`, async ({ page }) => {
    await page.goto(`/${locale}/today`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(locale === "en" ? "Today’s five" : "Les cinq du jour");
    // The five flip by one at a time (arrows, dots, swipe); medium cards follow (zack, 2026-12-23).
    const five = page.locator("section[aria-roledescription=carousel]").first();
    await expect(five.locator("[aria-roledescription=slide]")).toHaveCount(5);
    await expect(five.locator("article").first()).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("the lead card shows the province split", async ({ page }) => {
  await page.goto("/en/today");
  await expect(page.getByText("CANsensus says yes, by province").first()).toBeVisible();
});

test("making a call counts toward today's progress and shows on the card", async ({ page }) => {
  await page.goto("/en/today");
  await expect(page.getByText("0 of 5 called today")).toBeVisible();
  await page.getByRole("group", { name: "1 of 5" }).getByRole("heading").getByRole("link").click();
  await page.getByRole("button", { name: "Yes", exact: true }).first().click();
  await page.getByRole("button", { name: "Save my call" }).first().click();
  await page.goto("/en/today");
  await expect(page.getByText("1 of 5 called today")).toBeVisible();
  await expect(page.getByText("Your call: 75%")).toBeVisible();
});

for (const [locale, button, line] of [
  ["en", "Share my five", /I sided with Canada on \d of 5\. Where do you land\?/],
  ["fr", "Partager mes cinq", /Du même côté que le Canada pour \d sur 5\. Et vous\?/],
] as const) {
  test(`/${locale}/today offers a share line once all five are called`, async ({ page }) => {
    await page.goto(`/${locale}/today`);
    await expect(page.getByRole("button", { name: button })).toHaveCount(0);
    const hrefs = await page.locator("main a[href*='/q/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!.split("/q/")[1]!.split("?")[0]!))].slice(0, 5));
    await page.evaluate((slugs) => slugs.forEach((s) => localStorage.setItem(`consensa:call:${s}`, "75")), hrefs);
    await page.reload();
    await expect(page.getByRole("button", { name: button })).toBeVisible();
    await expect(page.getByText(line)).toBeVisible();
  });
}

test("Yes on a card opens the slider and Save right there, without leaving the page", async ({ page }) => {
  await page.goto("/en/today");
  const section = page.getByRole("region", { name: "From every topic" });
  const item = section.locator("article").first();
  await item.getByRole("link", { name: /^Answer Yes:/ }).click();
  await expect(page).toHaveURL(/\/en\/today$/);
  await expect(item.getByRole("slider")).toBeFocused();
  await item.getByRole("button", { name: "Save my call" }).click();
  await expect(item.getByRole("status").filter({ hasText: /You said Yes/ })).toBeVisible();
  await expect(page).toHaveURL(/\/en\/today$/);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test("the arrows flip through today's five, and only the story in view can be reached", async ({ page }) => {
  await page.goto("/en/today");
  const five = page.locator("section[aria-roledescription=carousel]").first();
  await expect(five.getByRole("button", { name: "Previous", includeHidden: true })).toBeDisabled();
  await expect(page.getByRole("group", { name: "2 of 5" })).toHaveAttribute("inert", "");
  // The dots work on every screen; the side arrows show from tablet width up (a phone swipes).
  await five.getByRole("button", { name: "2 of 5" }).click();
  await expect(page.getByRole("group", { name: "2 of 5" })).not.toHaveAttribute("inert", "");
  await expect(page.getByRole("group", { name: "1 of 5" })).toHaveAttribute("inert", "");
  await expect(five.getByRole("button", { name: "2 of 5" })).toHaveAttribute("aria-current", "true");
});
