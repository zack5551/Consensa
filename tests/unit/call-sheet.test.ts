import { describe, expect, it } from "vitest";
import { bestCall, boxes, inRange, MAX_BOXES, shouldOpen, sideOf, tally } from "@/lib/call-sheet";
import type { AnsweredCall } from "@/lib/come-back";

const now = new Date("2026-12-23T17:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

function call(slug: string, you: number, outcome: "yes" | "no", ago: number): AnsweredCall {
  const verdict = you === 50 ? "tossUp" : (you > 50) === (outcome === "yes") ? "calledIt" : "missed";
  return { slug, category: "economy", outcome, publishedAt: daysAgo(ago), crowd: 60, you, verdict };
}

describe("call sheet", () => {
  const calls = [call("a", 80, "yes", 1), call("b", 30, "no", 3), call("c", 65, "no", 10), call("d", 50, "yes", 12), call("e", 90, "yes", 200)];

  it("counts by the answer's date, inside each range", () => {
    expect(inRange(calls, "week", now).map((c) => c.slug)).toEqual(["a", "b"]);
    expect(inRange(calls, "month", now).map((c) => c.slug)).toEqual(["a", "b", "c", "d"]);
    expect(inRange(calls, "year", now)).toHaveLength(5);
    expect(inRange(calls, "all", now)).toHaveLength(5);
  });

  it("leaves a 50% call out of the count, and never shows a made-up 0%", () => {
    expect(tally(inRange(calls, "month", now))).toEqual({ right: 2, n: 3, percent: 67 });
    expect(tally([])).toEqual({ right: 0, n: 0, percent: null });
    expect(tally([call("x", 50, "yes", 1)]).percent).toBeNull();
  });

  it("picks the most confident call that landed on the right side", () => {
    expect(bestCall(calls)?.slug).toBe("e");
    expect(bestCall(inRange(calls, "month", now))?.slug).toBe("a");
    expect(bestCall([call("m", 65, "no", 1)])).toBeNull();
  });

  it("breaks a tie with the newest call", () => {
    expect(bestCall([call("old", 80, "yes", 9), call("new", 20, "no", 2)])?.slug).toBe("new");
  });

  it("shows the boxes oldest first: since the last visit, or else the latest", () => {
    const since = boxes([calls[1]!, calls[0]!], calls);
    expect(since.sinceLastVisit).toBe(true);
    expect(since.items.map((c) => c.slug)).toEqual(["b", "a"]);
    const latest = boxes([], calls);
    expect(latest.sinceLastVisit).toBe(false);
    expect(latest.items.map((c) => c.slug)).toEqual(["e", "d", "c", "b", "a"]);
    const many = Array.from({ length: 12 }, (_, i) => call(`q${i}`, 70, "yes", i + 1));
    expect(boxes(many, many).items).toHaveLength(MAX_BOXES);
    expect(boxes(many, many).items.at(-1)?.slug).toBe("q0");
  });

  it("says a call on the side it leaned to", () => {
    expect(sideOf(80)).toEqual({ side: "yes", percent: 80 });
    expect(sideOf(30)).toEqual({ side: "no", percent: 70 });
    expect(sideOf(50)).toEqual({ side: "yes", percent: 50 });
  });

  it("opens by itself at most once a day, and only with something new", () => {
    expect(shouldOpen(null, "2026-12-23", true)).toBe(true);
    expect(shouldOpen("2026-12-22", "2026-12-23", true)).toBe(true);
    expect(shouldOpen("2026-12-23", "2026-12-23", true)).toBe(false);
    expect(shouldOpen(null, "2026-12-23", false)).toBe(false);
  });
});
