import { describe, expect, it } from "vitest";
import { editDistance, suggestEmail } from "@/lib/email-help";
import { inboxFor } from "@/lib/email-inbox";
import { isDisposableEmail } from "@/lib/server/disposable-email";
import list from "@/lib/server/data/disposable-domains.json";

describe("suggestEmail", () => {
  it.each([
    ["sam@gmial.com", "sam@gmail.com"],
    ["sam@gmail.con", "sam@gmail.com"],
    ["sam@hotmial.ca", "sam@hotmail.ca"],
    ["sam@videotron.cs", "sam@videotron.ca"],
    ["sam@sympatio.ca", "sam@sympatico.ca"],
    ["sam@yahooo.ca", "sam@yahoo.ca"],
    ["sam@company.con", "sam@company.com"],
    [" Sam@GMAIL.CON ", "sam@gmail.com"],
  ])("%s → %s", (typed, expected) => {
    expect(suggestEmail(typed)).toBe(expected);
  });

  it.each(["sam@gmail.com", "sam@videotron.ca", "sam@ulaval.ca", "sam@startup.co", "sam@mt.com", "sam@example.org", "not-an-email", "sam@", "@gmail.com"])("leaves %s alone", (typed) => {
    expect(suggestEmail(typed)).toBeNull();
  });

  it("counts a swap of two letters as one slip", () => {
    expect(editDistance("gmial", "gmail")).toBe(1);
    expect(editDistance("", "abc")).toBe(3);
  });
});

describe("inboxFor", () => {
  it("knows the big providers and nothing else", () => {
    expect(inboxFor("sam@gmail.com")?.name).toBe("Gmail");
    expect(inboxFor("sam@hotmail.ca")?.name).toBe("Outlook");
    expect(inboxFor("sam@yahoo.ca")?.href).toMatch(/^https:\/\//);
    expect(inboxFor("sam@ulaval.ca")).toBeNull();
  });
});

describe("isDisposableEmail", () => {
  it("refuses listed throwaway domains and their subdomains", () => {
    expect(isDisposableEmail("x@mailinator.com")).toBe(true);
    expect(isDisposableEmail("x@inbox.mailinator.com")).toBe(true);
    expect(isDisposableEmail("X@MAILINATOR.COM")).toBe(true);
  });

  it("never refuses everyday Canadian and global providers", () => {
    for (const domain of ["gmail.com", "outlook.com", "hotmail.ca", "yahoo.ca", "icloud.com", "videotron.ca", "sympatico.ca", "bell.net", "shaw.ca", "telus.net", "rogers.com", "cogeco.ca", "eastlink.ca", "proton.me", "ulaval.ca", "canada.ca"]) {
      expect(isDisposableEmail(`sam@${domain}`), domain).toBe(false);
    }
  });

  it("uses a pinned, public-domain list of a sensible size", () => {
    expect(list.licence).toBe("CC0-1.0");
    expect(list.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(list.domains.length).toBeGreaterThan(5000);
    expect(list.domains.every((d) => d === d.toLowerCase() && d.includes("."))).toBe(true);
  });
});
