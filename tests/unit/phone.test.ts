import { describe, expect, it } from "vitest";
import en from "@/i18n/dictionaries/en";
import fr from "@/i18n/dictionaries/fr";
import { canadianPhone, formatPhone, phoneContact } from "@/lib/phone";
import { fill } from "@/lib/text";

describe("canadianPhone", () => {
  it("reads the ways Canadians type a cell number", () => {
    for (const typed of ["514 555 1234", "(514) 555-1234", "514.555.1234", "5145551234", "1 514 555 1234", "+1 514-555-1234", "+15145551234"]) {
      expect(canadianPhone(typed)).toBe("+15145551234");
    }
  });

  it("refuses numbers outside Canada and junk, so they never cost a text", () => {
    for (const typed of ["212 555 1234", "+44 20 7946 0958", "514 055 1234", "514 911 1234", "514 555 123", "514 555 12345", "abc", "", "+1 514 555 1234 ext 2", "1".repeat(41)]) {
      expect(canadianPhone(typed)).toBeNull();
    }
  });

  it("knows the newer overlay codes", () => {
    for (const area of ["263", "354", "368", "382", "468", "742", "753", "942"]) expect(canadianPhone(`${area} 555 1234`)).toBe(`+1${area}5551234`);
  });
});

describe("formatPhone and phoneContact", () => {
  it("writes the number the Canadian way", () => {
    expect(formatPhone("+15145551234")).toBe("514 555-1234");
    expect(formatPhone("15145551234")).toBe("514 555-1234");
  });

  it("matches the database's contact_hash input, with or without the +", () => {
    expect(phoneContact("15145551234")).toBe("tel:+15145551234");
    expect(phoneContact("+15145551234")).toBe("tel:+15145551234");
  });
});

/** The GSM-7 basic set: a text outside it is sent as UCS-2, which halves the length of one text and doubles the cost. */
const GSM7 = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà]*$/;

describe("the sign-in text", () => {
  it.each([
    ["en", en.signIn.phone.sms],
    ["fr", fr.signIn.phone.sms],
  ])("%s fits in one plain text (GSM-7, 160 characters) with a long site name", (_, template) => {
    const text = fill(template, { code: "123456", host: "consensa-omega.vercel.app" });
    expect(text).toMatch(GSM7);
    expect(text.length).toBeLessThanOrEqual(160);
    // The last line lets phones offer the code from the text, for this site only.
    expect(text.endsWith("\n\n@consensa-omega.vercel.app #123456")).toBe(true);
  });
});
