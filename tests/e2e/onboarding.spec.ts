import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => `${v.id}: ${v.help}`);

test("an adult goes through onboarding in French with every consent unticked by default", async ({ page }) => {
  await page.goto("/fr/welcome");
  expect(await axe(page)).toEqual([]);

  // Three screens now (2026-12-20): the language comes from the address, and there's no topics screen.
  await expect(page.getByText("Étape 1 sur 3")).toBeVisible();
  await expect(page.getByRole("heading", { name: "D’abord, quel âge avez-vous?" })).toBeVisible();
  await page.getByLabel("Date de naissance").fill("1990-05-01");
  await page.getByRole("button", { name: "Continuer" }).click();

  await expect(page.getByRole("heading", { name: "Où habitez-vous?" })).toBeVisible();
  await page.getByLabel("Quebec").or(page.getByLabel("Québec")).first().check();
  await page.getByRole("button", { name: "Continuer" }).click();

  await expect(page.getByRole("heading", { name: "Gardez votre bilan" })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();

  await page.getByLabel("Courriel", { exact: true }).fill("lea@exemple.ca");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Acceptez les conditions d’utilisation pour continuer.")).toBeVisible();
  // LEX’s “Before you start” box sits above the consents (2026-12-19).
  await expect(page.getByRole("heading", { name: "Avant de commencer" })).toBeVisible();

  // The disclaimer tick stays off until its box is scrolled to the end (LEX, 2026-12-20).
  const agree = page.getByRole("checkbox", { name: /J’ai lu l’avis de non-responsabilité au complet/ });
  await expect(agree).toBeDisabled();
  await expect(page.getByText("Lisez l’avis jusqu’à la fin et cochez la case pour continuer.")).toBeVisible();
  await page.getByRole("region", { name: /faites défiler pour tout lire/ }).evaluate((box) => box.scrollTo(0, box.scrollHeight));
  await expect(page.getByText("Vous avez atteint la fin. Vous pouvez maintenant cocher la case.")).toBeVisible();
  await agree.check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Acceptez les conditions d’utilisation pour continuer.")).toBeVisible();

  await page.getByRole("checkbox", { name: /J’accepte les conditions d’utilisation/ }).check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "C’est parti." })).toBeVisible();
  const profile = await page.evaluate(() => window.localStorage.getItem("consensa:profile"));
  expect(profile).toContain('"readToEnd":true');
  await expect(page.getByText("Résultats anonymes : non · Statistiques d’usage : non · Courriels : non".replace(/ :/g, " :"))).toBeVisible();

  const stored = await page.evaluate(() => window.localStorage.getItem("consensa:profile"));
  expect(stored).not.toBeNull();
  expect(stored).not.toContain("1990");
});

test("someone under 18 is stopped and stays stopped for the visit", async ({ page }) => {
  await page.goto("/en/welcome");
  await page.getByLabel("Date of birth").fill("2012-01-01");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "CANsensus is for people 18 and over" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "CANsensus is for people 18 and over" })).toBeVisible();
});

test("choosing the other language moves onboarding to that language", async ({ page }) => {
  await page.goto("/en/welcome");
  await page.getByRole("banner").getByRole("link", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/fr\/welcome$/);
  await expect(page.getByRole("heading", { name: "D’abord, quel âge avez-vous?" })).toBeVisible();
});

for (const locale of ["en", "fr"] as const) {
  test(`sign in in ${locale}: validates, then confirms without saying whether the account exists`, async ({ page }) => {
    await page.goto(`/${locale}/sign-in`);
    expect(await axe(page)).toEqual([]);
    const email = page.getByLabel(locale === "en" ? "Email" : "Courriel", { exact: true });
    await email.fill("nope");
    await page.getByRole("button", { name: locale === "en" ? "Email me a code" : "M’envoyer un code" }).click();
    await expect(email).toHaveAttribute("aria-invalid", "true");
    await email.fill("sam@example.ca");
    await page.getByRole("button", { name: locale === "en" ? "Email me a code" : "M’envoyer un code" }).click();
    await expect(page.getByRole("heading", { level: 2 })).toHaveText(locale === "en" ? "Check your email" : "Vérifiez vos courriels");
  });
}

test("sign-in and onboarding carry the question page through, and finish there", async ({ page }) => {
  const question = "/en/q/boc-cut-dec-2026";
  await page.goto(`/en/sign-in?next=${question}`);
  await expect(page.getByRole("main").getByRole("link", { name: "Get started" })).toHaveAttribute("href", `/en/welcome?next=${question}`);
  await page.getByRole("main").getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/welcome\\?next=${question}$`));

  await page.getByLabel("Date of birth").fill("1990-05-01");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Email", { exact: true }).fill("sam@example.ca");
  await page.getByRole("region", { name: /scroll to read it all/ }).evaluate((box) => box.scrollTo(0, box.scrollHeight));
  await page.getByRole("checkbox", { name: /I’ve read the whole disclaimer/ }).check();
  await page.getByRole("checkbox", { name: /I agree to the terms of use/ }).check();
  await page.getByRole("button", { name: "Create my account" }).click();
  await expect(page.getByRole("main").getByRole("link", { name: "Make your first call" })).toHaveAttribute("href", question);
});

test("a likely email typo gets a suggestion, which only changes the address when tapped", async ({ page }) => {
  await page.goto("/en/sign-in");
  const email = page.getByLabel("Email", { exact: true });
  await email.fill("sam@gmial.con");
  await expect(page.getByText("Did you mean sam@gmail.com?")).toHaveCount(0); // not while typing
  await email.blur();
  await expect(page.getByText("Did you mean sam@gmail.com?")).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await expect(email).toHaveValue("sam@gmial.con");
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(email).toHaveValue("sam@gmail.com");
  await expect(page.getByText(/Did you mean/)).toHaveCount(0);

  await page.goto("/fr/welcome");
  await page.getByLabel("Date de naissance").fill("1990-05-01");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Continuer" }).click();
  const courriel = page.getByLabel("Courriel", { exact: true });
  await courriel.fill("lea@videotron.cs");
  await courriel.blur();
  await page.getByRole("button", { name: "Utiliser celle-ci" }).click();
  await expect(courriel).toHaveValue("lea@videotron.ca");
});

test("a next that leaves the site, or carries a query, is dropped", async ({ page }) => {
  for (const next of ["//evil.com", "https://evil.com", "/en/../..", "/en/q/boc-cut-dec-2026?utm_source=mail"]) {
    await page.goto(`/en/sign-in?next=${encodeURIComponent(next)}`);
    await expect(page.getByRole("main").getByRole("link", { name: "Get started" })).toHaveAttribute("href", "/en/welcome");
  }
});

test("the header language switch and sign-in button keep the question on onboarding and sign-in", async ({ page }) => {
  const question = "/en/q/boc-cut-dec-2026";
  const header = page.getByRole("banner");
  await page.goto(`/en/welcome?next=${question}`);
  await expect(header.getByRole("link", { name: "Français" })).toHaveAttribute("href", "/fr/welcome?next=/fr/q/boc-cut-dec-2026");
  await expect(page.getByRole("main").getByText("You’ll come back to this question after.")).toBeVisible();
  await header.getByRole("link", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/fr\/welcome\?next=\/fr\/q\/boc-cut-dec-2026$/);
  await expect(page.getByRole("main").getByText("Vous reviendrez ensuite à cette question.")).toBeVisible();

  await page.goto(`/fr/sign-in?next=/fr/q/boc-cut-dec-2026`);
  await expect(header.getByRole("link", { name: "English" })).toHaveAttribute("href", `/en/sign-in?next=${question}`);
  await expect(page.getByRole("main").getByText("Vous reviendrez ensuite à cette question.")).toBeVisible();

  // No next, or an unsafe one: the plain other-language page, and no "come back" line.
  await page.goto(`/en/welcome?next=${encodeURIComponent("//evil.com")}`);
  await expect(header.getByRole("link", { name: "Français" })).toHaveAttribute("href", "/fr/welcome");
  await expect(page.getByRole("main").getByText("You’ll come back to this question after.")).toHaveCount(0);
});

test("the header sign-in button comes back to the question page, and onboarding's next", async ({ page, isMobile }) => {
  test.skip(isMobile, "the header sign-in button shows from desktop width");
  const header = page.getByRole("banner");
  const signIn = header.getByRole("link", { name: "Sign in" });
  await page.goto("/en/q/boc-cut-dec-2026");
  await expect(signIn).toHaveAttribute("href", "/en/sign-in?next=/en/q/boc-cut-dec-2026");
  await page.goto("/en/welcome?next=/en/q/boc-cut-dec-2026");
  await expect(signIn).toHaveAttribute("href", "/en/sign-in?next=/en/q/boc-cut-dec-2026");
  await page.goto("/en/today");
  await expect(signIn).toHaveAttribute("href", "/en/sign-in");
});
