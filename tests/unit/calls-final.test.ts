/**
 * A call is final (zack, 2026-12-24). The database refuses any change to a saved call's probability, whatever the
 * app sends: the newest migration that defines the calls trigger must carry that rule.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(__dirname, "..", "..", "supabase", "migrations");

describe("calls are final in the database", () => {
  it("the latest calls trigger refuses a changed probability", () => {
    const last = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .filter((sql) => /create or replace function public\.enforce_call_rules\(\)/.test(sql))
      .at(-1)!;
    expect(last).toMatch(/new\.probability is distinct from old\.probability/);
    expect(last).toMatch(/hint = 'final'/);
    expect(last).toMatch(/create trigger calls_enforce_rules/);
  });
});
