import { describe, expect, it } from "vitest";
import { distance, mailAppFor, suggestEmail } from "@/lib/email-typo";

describe("suggestEmail", () => {
  it("fixes common domain typos", () => {
    expect(suggestEmail("sam@gmial.com")).toBe("sam@gmail.com");
    expect(suggestEmail("sam@gmail.con")).toBe("sam@gmail.com");
    expect(suggestEmail("sam@gmial.con")).toBe("sam@gmail.com");
    expect(suggestEmail("sam@hotmial.ca")).toBe("sam@hotmail.ca");
    expect(suggestEmail("Sam@Videotron.ca ")).toBeNull();
    expect(suggestEmail("sam@vidaotron.ca")).toBe("sam@videotron.ca");
  });

  it("fixes only the ending on an unknown domain", () => {
    expect(suggestEmail("sam@example.con")).toBe("sam@example.com");
    expect(suggestEmail("sam@example.ca")).toBeNull();
  });

  it("leaves correct, unknown or broken addresses alone", () => {
    expect(suggestEmail("sam@gmail.com")).toBeNull();
    expect(suggestEmail("sam@universite-laval.ca")).toBeNull();
    expect(suggestEmail("sam")).toBeNull();
    expect(suggestEmail("@gmail.com")).toBeNull();
    expect(suggestEmail("sam@")).toBeNull();
  });
});

describe("mailAppFor", () => {
  it("names the webmail only when the address says which one", () => {
    expect(mailAppFor("a@gmail.com")?.name).toBe("Gmail");
    expect(mailAppFor("a@hotmail.ca")?.name).toBe("Outlook");
    expect(mailAppFor("a@yahoo.ca")?.name).toBe("Yahoo");
    expect(mailAppFor("a@videotron.ca")).toBeNull();
  });
});

it("distance counts single edits", () => {
  expect(distance("gmail", "gmial")).toBe(2);
  expect(distance("con", "com")).toBe(1);
  expect(distance("", "abc")).toBe(3);
});
