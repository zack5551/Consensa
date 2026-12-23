import { describe, expect, it } from "vitest";
import { addDay, dayStreak, MAX_DAYS, recentWeeks, torontoDay, weekOf, weekStreak } from "@/lib/day-streak";

describe("day streak", () => {
  it("counts days in a row ending today", () => {
    expect(dayStreak(["2026-12-17", "2026-12-18", "2026-12-19"], "2026-12-19")).toBe(3);
  });
  it("keeps a run that ended yesterday alive, and ends an older one", () => {
    expect(dayStreak(["2026-12-17", "2026-12-18"], "2026-12-19")).toBe(2);
    expect(dayStreak(["2026-12-16", "2026-12-17"], "2026-12-19")).toBe(0);
  });
  it("crosses month and year ends", () => {
    expect(dayStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01")).toBe(3);
  });
  it("is 0 with no days", () => {
    expect(dayStreak([], "2026-12-19")).toBe(0);
  });
  it("adds a day once, sorted, drops junk and keeps the latest MAX_DAYS", () => {
    expect(addDay(["2026-12-19", "junk", "2026-12-18"], "2026-12-19")).toEqual(["2026-12-18", "2026-12-19"]);
    const many = Array.from({ length: MAX_DAYS + 5 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
    const out = addDay(many, "2027-06-01");
    expect(out).toHaveLength(MAX_DAYS);
    expect(out.at(-1)).toBe("2027-06-01");
  });
  it("reads the Toronto date, not UTC", () => {
    expect(torontoDay(new Date("2026-12-19T03:30:00Z"))).toBe("2026-12-18");
  });
});

describe("week streak", () => {
  it("starts weeks on Monday", () => {
    expect(weekOf("2026-12-19")).toBe("2026-12-14"); // Saturday
    expect(weekOf("2026-12-14")).toBe("2026-12-14"); // Monday
    expect(weekOf("2026-12-20")).toBe("2026-12-14"); // Sunday
  });
  it("counts weeks in a row with a call, one call a week is enough", () => {
    expect(weekStreak(["2026-12-01", "2026-12-10", "2026-12-19"], "2026-12-19")).toBe(3);
  });
  it("keeps last week's run alive, and ends an older one", () => {
    expect(weekStreak(["2026-12-03", "2026-12-08"], "2026-12-19")).toBe(2);
    expect(weekStreak(["2026-12-03"], "2026-12-19")).toBe(0);
  });
  it("crosses the new year", () => {
    expect(weekStreak(["2026-12-24", "2026-12-31", "2027-01-05"], "2027-01-06")).toBe(3);
  });
});

describe("recent weeks", () => {
  it("marks the last n weeks, oldest first", () => {
    // Wed Dec 23 2026: this week starts Mon Dec 21, last week Dec 14, the one before Dec 7.
    expect(recentWeeks(["2026-12-22", "2026-12-08"], "2026-12-23", 3)).toEqual([true, false, true]);
    expect(recentWeeks([], "2026-12-23", 2)).toEqual([false, false]);
  });
});
