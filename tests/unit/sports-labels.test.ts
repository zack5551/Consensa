import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";

import { isSports, sportsCategories } from "@/lib/question";

/** LEX's sports-questions rules: a fan-forecast label next to the no-value label, and a non-affiliation footer. */
describe("sports labels", () => {
  it("has the fan-forecast label and the non-affiliation footer in both languages", () => {
    expect(en.legal.sportsLabel).toBe("Fan forecasts only. Not advice.");
    expect(en.legal.sportsFooter).toBe("Not affiliated with or endorsed by any league, team or player.");
    expect(fr.legal.sportsLabel).toBe("Prévisions de partisans seulement. Ce ne sont pas des conseils.");
    expect(fr.legal.sportsFooter).toBe("CANsensus n’est affilié à aucune ligue, équipe ou joueur, et n’est approuvé par aucun d’eux.");
  });

  it("shows them on sports screens only", () => {
    const gated = (file: string) => readFileSync(file, "utf8");
    expect(gated("src/app/[locale]/q/[slug]/page.tsx")).toMatch(/isSports\(q\.category\) && <SportsNotice label=\{t\.legal\.sportsLabel\} footer=\{t\.legal\.sportsFooter\}/);
    expect(gated("src/app/embed/[locale]/[slug]/page.tsx")).toMatch(/isSports\(q\.category\) && <SportsNotice label=/);
    expect(gated("src/app/[locale]/browse/[category]/page.tsx")).toMatch(/isSports\(category\) && <SportsNotice footer=\{t\.legal\.sportsFooter\}/);
  });

  it("covers hockey too: nothing compares a topic with \"sports\" directly, so every sports rule goes through isSports", () => {
    const files = execSync("git ls-files src", { encoding: "utf8" }).split("\n").filter((f) => /\.tsx?$/.test(f) && !f.startsWith("src/content/"));
    const direct = files.filter((f) => /category\s*[!=]==\s*"sports"/.test(readFileSync(f, "utf8")));
    expect(direct).toEqual([]);
    expect(sportsCategories).toEqual(["hockey", "sports"]);
    expect(isSports("hockey") && isSports("sports") && !isSports("culture")).toBe(true);
  });
});
