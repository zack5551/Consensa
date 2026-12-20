import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sampleQuestions } from "@/content/sample-questions";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";
import { scan } from "@/engine/safety/safety";
import { calledItFooter, cardSafe, crowdForCard } from "@/lib/share";
import { shareCardColors, shareCardTokens } from "@/lib/share-card-colors";
import { isAllowedPostUrl, isOfficialPost, pollPostText, questionPostLinks, questionSocialRows, xPostLength, X_POST_LIMIT, questionShareUrl, shareImageName, shareImagePath, shareLinks, socialLinkSchema, socialPollLine, socialPollSchema, type SocialPlatform } from "@/lib/social";

/** The gambling, trading and tip rules from the engine's lexicon (CLAUDE.md rule 1), the one home of those words. */
const lexiconRules = new Set(["gambling", "trading", "tip"]);
/**
 * LEX: no giveaway or reward wording on anything people share. "No prizes" is the one allowed mention, and in French it
 * is always « prix à gagner », in exactly these phrases. They are taken out before the check, so any other « gagn… »
 * still fails.
 */
const allowedPhrases = ["Aucun point, aucun prix à gagner", "Pas d’argent, aucun prix à gagner", "aucun achat ni aucun prix à gagner", "Aucun prix à gagner", "Sans prix à gagner", "sans prix à gagner"];
const hits = (line: string) => giveaway.filter((re) => re.test(withoutAllowed(line)));
const withoutAllowed = (line: string) => allowedPhrases.reduce((rest, phrase) => rest.replaceAll(phrase, ""), line);
const giveaway = [/\bgiveaway/i, /\bwin(s|ner|ners|ning)?\b/i, /\breward/i, /\bcontest/i, /\bgagn/i, /\bconcours\b/i, /\btirage/i, /\br[ée]compense/i];

const good = { platform: "x", yes: 719, no: 521, closedAt: "2026-11-05T18:00:00Z", url: "https://x.com/CANsensus/status/1" } as const;

describe("share text", () => {
  const question = "Will the Bank of Canada cut its policy rate at its December decision?";
  for (const [locale, t] of [["en", en], ["fr", fr]] as const) {
    it(`has no banned words and no giveaway wording (${locale})`, () => {
      const lines = [t.share.text.replace("{question}", question), ...Object.values(t.share), t.social.label, t.social.line, t.social.title];
      for (const line of lines) {
        expect(scan(line, lexiconRules), line).toEqual([]);
        expect(giveaway.filter((re) => re.test(withoutAllowed(line))), line).toEqual([]);
      }
    });
  }

  it("allows only the exact « prix à gagner » phrases, nothing else with « gagn… »", () => {
    expect(hits("Gratuit. Aucun prix à gagner.")).toEqual([]);
    expect(hits("Seule la précision compte. Aucun point, aucun prix à gagner.")).toEqual([]);
    expect(hits("Gratuit · Sans argent · Sans prix à gagner · 18 ans et plus")).toEqual([]);
    expect(hits("Aucun point à gagner.").length).toBeGreaterThan(0);
    expect(hits("Gratuit. Rien à gagner.").length).toBeGreaterThan(0);
    expect(hits("Aucun prix à gagner, mais gagnez en précision.").length).toBeGreaterThan(0);
    expect(hits("AUCUN PRIX À GAGNER").length).toBeGreaterThan(0);
  });

  it("never says a bare « aucun prix » or « sans prix » anywhere in French", () => {
    const all = (o: unknown): string[] => (typeof o === "string" ? [o] : typeof o === "object" && o !== null ? Object.values(o).flatMap(all) : []);
    const lines = all(fr).filter((line) => /\b(aucun|sans) prix\b/i.test(line));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line.replace(/\b(aucun|sans) prix à gagner\b/gi, ""), line).not.toMatch(/\b(aucun|sans) prix\b/i);
    for (const line of lines) expect(hits(line), line).toEqual([]);
  });

  it("says the post line in both languages, with the free label", () => {
    expect(en.share.text).toBe("{question} Make your call on CANsensus. Free. No prizes.");
    expect(fr.share.text).toBe("{question} Faites votre prévision sur CANsensus. Gratuit. Aucun prix à gagner.");
  });

  it("builds plain intent links that carry only the question URL", () => {
    const url = questionShareUrl("https://cansensus.ca/", "en", "boc-cut-dec-2026");
    expect(url).toBe("https://cansensus.ca/en/q/boc-cut-dec-2026");
    const links = shareLinks(`${question} Make your call on CANsensus. Free. No prizes.`, url);
    expect(new URL(links.x).host).toBe("twitter.com");
    expect(new URL(links.x).searchParams.get("url")).toBe(url);
    expect(new URL(links.facebook).host).toBe("www.facebook.com");
    expect(new URL(links.facebook).searchParams.get("u")).toBe(url);
    expect(new URL(links.threads).host).toBe("www.threads.net");
    expect(new URL(links.threads).searchParams.get("text")).toContain(url);
    for (const link of Object.values(links)) expect([...new URL(link).searchParams.keys()].every((k) => ["text", "url", "u"].includes(k))).toBe(true);
    expect(decodeURIComponent(url)).not.toMatch(/[?&=]/);
  });
});

describe("socialPolls schema", () => {
  it("accepts a good poll, with or without www.", () => {
    expect(socialPollSchema.safeParse(good).success).toBe(true);
    expect(socialPollSchema.safeParse({ ...good, platform: "facebook", url: "https://www.facebook.com/cansensus/posts/1" }).success).toBe(true);
  });

  it.each([
    ["a bad host", { url: "https://evil.example/status/1" }],
    ["a lookalike host", { url: "https://x.com.evil.example/status/1" }],
    ["a platform that does not match the host", { platform: "threads" }],
    ["plain http", { url: "http://x.com/CANsensus/status/1" }],
    ["a negative count", { no: -1 }],
    ["a fractional count", { yes: 10.5 }],
    ["zero votes", { yes: 0, no: 0 }],
    ["a date that is not ISO", { closedAt: "Nov 5" }],
  ])("rejects %s", (_, patch) => {
    expect(socialPollSchema.safeParse({ ...good, ...patch }).success).toBe(false);
  });

  it("allows only the four platforms' hosts", () => {
    expect(["https://threads.net/a", "https://www.threads.com/@cansensus/post/1", "https://www.instagram.com/p/1", "https://x.com/a"].every(isAllowedPostUrl)).toBe(true);
    expect(["https://twitter.com/a", "https://youtube.com/a", "not a url"].some(isAllowedPostUrl)).toBe(false);
  });

  it("names the platform and close date, with localized numbers", () => {
    expect(socialPollLine(good, en.social, "en")).toBe("X poll, Nov 5: 58% yes · 1,240 votes");
    expect(socialPollLine(good, fr.social, "fr")).toBe("Sondage X, 5 nov.\u00A0: 58\u00A0% de oui · 1\u00A0240\u00A0votes");
  });

  it("the sample question carries a valid, marked sample poll", () => {
    const withPolls = sampleQuestions.filter((q) => (q.socialPolls ?? []).length > 0);
    expect(withPolls.length).toBe(1);
    expect(withPolls[0]!.socialPolls!.every((p) => p.sample === true)).toBe(true);
  });
});

describe("share card", () => {
  it("shows the crowd number only when it is real and has 5 or more calls", () => {
    expect(crowdForCard({ forecasters: 4, hiddenProvinces: [] }, 62)).toBeNull();
    expect(crowdForCard({ forecasters: 5, hiddenProvinces: [] }, 62)).toBe(62);
  });

  it("never puts a sample number on a card", () => {
    expect(crowdForCard({ forecasters: 1240 }, 62)).toBeNull();
    for (const q of sampleQuestions) expect(crowdForCard(q, 50)).toBeNull();
  });

  it("keeps every sample question and card label whole, and drops what the brand fonts cannot draw", () => {
    const labels = [en, fr].flatMap((t) => [t.share.calledItFooter, t.share.calledItSports, t.legal.sportsFooter, t.question.makeYourCall, t.question.canadaSays, t.question.canadaSaid, t.question.yes, t.question.no, t.share.cardCalls, t.share.cardCloses, t.share.cardClosed, t.share.cardCancelled]);
    for (const text of [...sampleQuestions.flatMap((q) => [q.question.en, q.question.fr]), ...labels]) expect(cardSafe(text)).toBe(text);
    expect(cardSafe("38\u202F% \u{1F3D2} 日本")).toBe("38\u00A0%  ");
  });

  it("uses the same footer as the Called it! card, plus the fan-forecast line on sports cards", () => {
    for (const [locale, t] of [["en", en], ["fr", fr]] as const) {
      expect(calledItFooter(t, "economy"), locale).toEqual({ footer: t.share.calledItFooter, sports: [] });
      expect(calledItFooter(t, "sports"), locale).toEqual({ footer: t.share.calledItFooter, sports: [t.share.calledItSports, t.legal.sportsFooter] });
    }
    expect(en.share.calledItFooter).toBe("Free. No prizes. No cash value.");
    expect(fr.share.calledItFooter).toBe("Gratuit. Aucun prix à gagner. Aucune valeur monétaire.");
    expect(en.share.calledItSports).toBe("Fan forecasts only.");
    expect(fr.share.calledItSports).toBe("Prévisions de partisans seulement.");
    const card = readFileSync(join(__dirname, "..", "..", "src", "components", "share-card-image.tsx"), "utf8");
    expect(card).toMatch(/const legal = calledItFooter\(t, q\.category\)/);
    // LEX 2026-12-19: the "crowd forecast, not a scientific poll" line comes first, on every card.
    expect(card).toMatch(/<CardFrame footer=\{cardSafe\(legal\.footer\)\} sportsFooter=\{\[cardSafe\(t\.legal\.forecastShort\), \.\.\.legal\.sports\.map\(cardSafe\)\]\}>/);
  });

  it("uses colours that still match PRISM's light tokens", () => {
    const css = readFileSync(join(__dirname, "..", "..", "brand", "tokens", "tokens.css"), "utf8");
    const light = css.split(':root[data-theme="dark"]')[0]!;
    for (const [key, token] of Object.entries(shareCardTokens)) {
      const m = light.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`));
      expect(m?.[1]?.toLowerCase(), token).toBe(shareCardColors[key as keyof typeof shareCardColors].toLowerCase());
    }
  });
});

describe("questionPostLinks (the platform logos on a question page)", () => {
  const poll = { platform: "x" as const, yes: 3, no: 1, closedAt: "2026-11-05T18:00:00Z", url: "https://x.com/CANsensus/status/77" };

  it("gives one link per platform, in a fixed order, editor links first", () => {
    const links = questionPostLinks(
      {
        socialLinks: [
          { platform: "facebook", url: "https://www.facebook.com/CANsensus/posts/1" },
          { platform: "x", url: "https://x.com/CANsensus/status/5" },
          { platform: "x", url: "https://x.com/CANsensus/status/6" },
        ],
        socialPolls: [poll],
      },
      "en",
    );
    expect(links).toEqual([
      { platform: "x", url: "https://x.com/CANsensus/status/5" },
      { platform: "facebook", url: "https://www.facebook.com/CANsensus/posts/1" },
    ]);
  });

  it("uses a real poll's post and an X post id, never a sample poll", () => {
    expect(questionPostLinks({ socialPolls: [{ ...poll, sample: true }] }, "en")).toEqual([]);
    expect(questionPostLinks({ socialPolls: [poll] }, "en")).toEqual([{ platform: "x", url: poll.url }]);
    expect(questionPostLinks({ socialPosts: [{ platform: "x", postId: "123", locale: "fr" }] }, "fr")).toEqual([{ platform: "x", url: "https://x.com/CANsensus/status/123" }]);
    // Meta ids don't make an address on their own, and an X id posted in French stays off the English page.
    expect(questionPostLinks({ socialPosts: [{ platform: "facebook", postId: "1_2", locale: "en" }, { platform: "x", postId: "9", locale: "fr" }] }, "en")).toEqual([]);
  });

  it("keeps a French-only link off the English page", () => {
    const q = { socialLinks: [{ platform: "instagram" as const, url: "https://www.instagram.com/cansensus/p/abc/", locale: "fr" as const }] };
    expect(questionPostLinks(q, "en")).toEqual([]);
    expect(questionPostLinks(q, "fr")).toHaveLength(1);
  });

  it("drops any address that isn't https on that platform's own host", () => {
    const bad = ["https://x.com:8443/CANsensus/status/1", "http://x.com/CANsensus/status/1", "https://x.com.evil.ca/CANsensus/status/1", "https://user:pw@x.com/CANsensus/status/1", "javascript:alert(1)", "https://instagram.com/cansensus/p/1"];
    expect(questionPostLinks({ socialLinks: bad.map((url) => ({ platform: "x" as const, url })) }, "en")).toEqual([]);
  });

  it("the content schema refuses a link on the wrong platform or with extra fields", () => {
    expect(socialLinkSchema.safeParse({ platform: "x", url: "https://www.facebook.com/p/1" }).success).toBe(false);
    expect(socialLinkSchema.safeParse({ platform: "threads", url: "https://www.threads.net/@cansensus/post/1" }).success).toBe(true);
    expect(socialLinkSchema.safeParse({ platform: "x", url: "https://x.com/CANsensus/status/1", user: "someone" }).success).toBe(false);
  });

  it("links only to posts on our own @CANsensus account (LEX)", () => {
    const ok: [SocialPlatform, string][] = [
      ["x", "https://x.com/CANsensus/status/1"],
      ["threads", "https://www.threads.com/@cansensus/post/abc"],
      ["facebook", "https://www.facebook.com/CANsensus/posts/1"],
      ["instagram", "https://www.instagram.com/cansensus/p/abc/"],
      ["instagram", "https://www.instagram.com/stories/CANsensus/123/"],
    ];
    for (const [platform, url] of ok) expect(isOfficialPost(platform, url), url).toBe(true);
    const others: [SocialPlatform, string][] = [
      ["x", "https://x.com/someoneelse/status/1"],
      ["x", "https://x.com/i/status/1"],
      ["x", "https://x.com/CANsensus"],
      ["threads", "https://www.threads.com/cansensus/post/abc"],
      ["facebook", "https://www.facebook.com/CANsensusFake/posts/1"],
      ["instagram", "https://www.instagram.com/p/abc/"],
      ["instagram", "https://www.instagram.com/stories/someoneelse/1/"],
    ];
    for (const [platform, url] of others) expect(isOfficialPost(platform, url), url).toBe(false);
  });
});

describe("questionSocialRows (each logo with its own poll result)", () => {
  const ig = { platform: "instagram" as const, yes: 6, no: 4, closedAt: "2026-11-20T18:00:00Z", url: "https://www.instagram.com/stories/cansensus/9/" };

  it("puts each result on its own platform's row, in platform order, and hides a platform with no result yet", () => {
    const x = { ...ig, platform: "x" as const, url: "https://x.com/CANsensus/status/1" };
    const rows = questionSocialRows({ socialPolls: [ig, x], socialLinks: [{ platform: "facebook", url: "https://www.facebook.com/CANsensus/posts/1" }] }, "en");
    expect(rows).toEqual([
      { platform: "x", poll: x, url: x.url },
      { platform: "instagram", poll: ig, url: ig.url },
    ]);
  });

  it("a sample result never links, and a poll off our account falls back to our official link", () => {
    expect(questionSocialRows({ socialPolls: [{ ...ig, sample: true }] }, "en")).toEqual([{ platform: "instagram", poll: { ...ig, sample: true }, url: undefined }]);
    const foreign = { ...ig, url: "https://www.instagram.com/someoneelse/p/1/" };
    expect(questionSocialRows({ socialPolls: [foreign] }, "en")[0]?.url).toBeUndefined();
    expect(questionSocialRows({ socialPolls: [foreign], socialLinks: [{ platform: "instagram", url: "https://www.instagram.com/cansensus/p/2/" }] }, "en")[0]?.url).toBe("https://www.instagram.com/cansensus/p/2/");
  });

  it("on a sports question, drops a platform poll that closed after the start (pre-game only)", () => {
    expect(questionSocialRows({ socialPolls: [ig] }, "en", { pollsCloseBy: "2026-11-20T18:00:00Z" })).toHaveLength(1);
    expect(questionSocialRows({ socialPolls: [ig] }, "en", { pollsCloseBy: "2026-11-20T17:59:00Z" })).toEqual([]);
  });

  it("is empty when there is nothing to show", () => {
    expect(questionSocialRows({}, "fr")).toEqual([]);
  });
});

describe("the text zack posts with an X poll", () => {
  const link = "https://consensa-omega.vercel.app/en/q/boc-cut-dec-2026";

  it("fits in one X post for every sample question, in both languages", () => {
    for (const q of sampleQuestions) {
      for (const [dict, locale] of [[en, "en"], [fr, "fr"]] as const) {
        for (const replyRoute of [false, true]) {
          const text = pollPostText(dict.social, q.question[locale], link, { sports: q.category === "sports", replyRoute });
          expect(xPostLength(text), `${q.slug} ${locale}`).toBeLessThanOrEqual(X_POST_LIMIT);
          expect(text).toContain(link);
        }
      }
    }
  });

  it("adds the reply route only once social voting is on, and only when it fits (LEX)", () => {
    expect(pollPostText(en.social, "Q?", link, { sports: false })).not.toContain("linked account");
    expect(pollPostText(en.social, "Q?", link, { sports: false, replyRoute: true })).toContain("reply YES or NO from a linked account");
    const long = `${"Will it ".repeat(20)}?`;
    expect(pollPostText(en.social, long, link, { sports: false, replyRoute: true })).not.toContain("linked account");
    expect(pollPostText(en.social, long, link, { sports: false, replyRoute: true, platform: "threads" })).toContain("linked account");
  });

  it("asks for reactions on Facebook and comments on Instagram", () => {
    expect(pollPostText(en.social, "Q?", link, { sports: false, platform: "facebook" })).toContain("react 👍 for yes or 😮 for no, or comment ✅ YES or ❌ NO");
    expect(pollPostText(fr.social, "Q?", link, { sports: false, platform: "facebook" })).toContain("réagissez 👍 pour oui ou 😮 pour non, ou commentez ✅ OUI ou ❌ NON");
    expect(pollPostText(fr.social, "Q?", link, { sports: false, platform: "instagram" })).toContain("commentez OUI ou NON");
  });

  it("says free and no prizes, and sports say fan forecasts only and not affiliated", () => {
    for (const platform of ["x", "threads", "facebook", "instagram"] as const) {
      expect(pollPostText(en.social, "Q?", link, { sports: false, platform })).toMatch(/Free\. No prizes\.$/);
      expect(pollPostText(fr.social, "Q?", link, { sports: false, platform })).toMatch(/Gratuit\. Aucun prix à gagner\.$/);
      expect(pollPostText(en.social, "Q?", link, { sports: true, platform })).toMatch(/Fan forecasts only\. Not affiliated with any league or team\.$/);
      expect(pollPostText(fr.social, "Q?", link, { sports: true, platform })).toMatch(/Prévisions de partisans seulement\. Non affilié à aucune ligue ni équipe\.$/);
    }
  });

  it("counts a link as 23 characters, like X", () => {
    expect(xPostLength(`a ${"https://example.ca/" + "x".repeat(200)} b`)).toBe(27);
  });
});

it("a sports poll that ends after the game starts stays off the page, even while its totals are early", () => {
  const ig = { platform: "x" as const, yes: 6, no: 4, closedAt: "2026-11-20T12:00:00Z", endsAt: "2026-11-21T00:00:00Z", url: "https://x.com/CANsensus/status/9" };
  expect(questionSocialRows({ socialPolls: [ig] }, "en", { pollsCloseBy: "2026-11-20T18:00:00Z" })).toEqual([]);
});

describe("Instagram share card", () => {
  it("points to the page's own card, same-origin, with no host and no query", () => {
    expect(shareImagePath("https://cansensus.ca/en/q/boc-cut-dec-2026")).toBe("/en/q/boc-cut-dec-2026/opengraph-image");
    expect(shareImagePath("https://cansensus.ca/fr/q/boc-cut-dec-2026/called-it/yes/")).toBe("/fr/q/boc-cut-dec-2026/called-it/yes/opengraph-image");
  });

  it("names the saved file after the question only", () => {
    expect(shareImageName("https://cansensus.ca/en/q/boc-cut-dec-2026")).toBe("cansensus-boc-cut-dec-2026.png");
    expect(shareImageName("https://cansensus.ca/fr/q/boc-cut-dec-2026/called-it/no")).toBe("cansensus-boc-cut-dec-2026-called-it-no.png");
  });
});
