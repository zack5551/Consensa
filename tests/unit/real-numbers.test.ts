import { afterEach, describe, expect, it, vi } from "vitest";
import { sampleQuestions } from "@/content/sample-questions";
import { toBoardRow, topMovers } from "@/lib/board";
import { buildLandingStats } from "@/lib/landing-stats";
import { applyLive, withoutSample } from "@/lib/live-crowd";
import { crowdBrier, crowdNow, crowdRecord, hasCrowd } from "@/lib/question";
import { formatVoters } from "@/lib/format";
import { realNumbersOnly } from "@/lib/real-numbers";

// Real numbers only (zack, 2026-12-19): the live site never shows a made-up crowd number.
const base = sampleQuestions.find((q) => q.forecasters > 0)!;

describe("real numbers only", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is off in unit tests unless forced, and on with the database key or the switch", () => {
    expect(realNumbersOnly()).toBe(false);
    vi.stubEnv("CONSENSA_REAL_NUMBERS", "1");
    expect(realNumbersOnly()).toBe(true);
  });

  it("strips every sample number from a question", () => {
    const q = withoutSample(base);
    expect(hasCrowd(q)).toBe(false);
    expect(q.forecasters).toBe(0);
    // "0 voters", exactly (zack, 2026-12-24), and the number starts at 50%.
    expect(q.fewCalls).toBeUndefined();
    expect(crowdNow(q)).toBe(50);
    expect(formatVoters(q, "en", { voters: "{n} voters", votersOne: "1 voter" })).toBe("0 voters");
    expect(q.languages).toBeUndefined();
    expect(q.why).toBeUndefined();
    expect(q.events).toEqual([]);
    expect(q.hiddenProvinces?.length).toBe(Object.keys(q.provinces).length);
    expect(Object.values(q.provinces).every((v) => v === 50)).toBe(true);
    expect(q.question).toEqual(base.question);
    expect(hasCrowd(base)).toBe(true);
  });

  it("gives a stripped question no crowd score", () => {
    const resolved = sampleQuestions.find((q) => q.resolution.result && q.resolution.result.outcome !== "cancelled" && crowdBrier(q) !== null)!;
    expect(crowdBrier(withoutSample(resolved))).toBeNull();
    expect(crowdRecord([withoutSample(resolved)]).resolved).toBe(0);
  });

  it("brings the crowd back once real calls arrive", () => {
    const live = applyLive(withoutSample(base), { n: 12, mean: 64 });
    expect(hasCrowd(live)).toBe(true);
    expect(live.noCrowd).toBeUndefined();
  });

  it("keeps a question with no crowd off the movers list", () => {
    const now = new Date("2026-11-06T12:00:00Z");
    const row = { ...toBoardRow(withoutSample(base), now), day: 9 };
    expect(row.noCrowd).toBe(true);
    expect(topMovers([row])).toEqual([]);
  });

  it("leaves the calls stat out rather than show a made-up or zero total", () => {
    const { stats, columns } = buildLandingStats({
      calls: null,
      open: "30",
      record: { resolved: 0, meanBrier: null, rightSide: null },
      labels: { forecasters: "calls", questions: "open", resolved: "resolved", calledRight: "right" },
      formatCount: String,
      formatPercent: (n) => `${n}%`,
    });
    expect(stats).toEqual([["30", "open"]]);
    expect(columns).toBe("");
  });
});
