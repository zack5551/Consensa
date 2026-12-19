import { describe, expect, it } from "vitest";
import { provenDesks } from "@/engine/pipeline";
import type { QueueItem } from "@/engine/types";

const NOW = new Date("2026-12-19T15:00:00Z");
const item = (desk: string, status: QueueItem["status"], daysAgo = 1) =>
  ({ desk, status, createdAt: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString() }) as unknown as QueueItem;

describe("provenDesks", () => {
  it("gives the extra share to a desk landing at least 40% of 4+ recent drafts", () => {
    const items = [item("culture", "published"), item("culture", "published"), item("culture", "rejected"), item("culture", "needsChanges"), item("economy", "published"), item("economy", "rejected"), item("economy", "rejected"), item("economy", "rejected")];
    expect([...provenDesks(items, NOW)]).toEqual(["culture"]);
  });

  it("needs at least 4 drafts, and ignores drafts older than 3 days", () => {
    const items = [item("sports", "published"), item("sports", "published"), item("sports", "approved"), item("science", "published", 5), item("science", "published", 5), item("science", "published", 5), item("science", "published", 5)];
    expect(provenDesks(items, NOW).size).toBe(0);
  });
});
