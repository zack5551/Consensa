import { beforeEach, describe, expect, it, vi } from "vitest";

const { admin } = vi.hoisted(() => ({ admin: { client: null as null | { rpc: ReturnType<typeof vi.fn> } } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ adminSupabase: () => admin.client }));

async function load() {
  vi.resetModules();
  return import("@/lib/server/shared-limit");
}

describe("sharedLimiter", () => {
  beforeEach(() => {
    admin.client = null;
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("follows the database counter, which every server shares", async () => {
    const rpc = vi.fn(async () => ({ data: false, error: null }));
    admin.client = { rpc };
    const { sharedLimiter } = await load();
    const allow = sharedLimiter({ bucket: "sms:all:day", limit: 50, windowMs: 86_400_000 });
    expect(await allow("all")).toBe(false);
    expect(rpc).toHaveBeenCalledWith("rate_limit_hit", { p_bucket: "sms:all:day", p_key: expect.stringMatching(/^[0-9a-f]{64}$/), p_limit: 50, p_window_seconds: 86_400 });
  });

  it("never sends the key itself to the database, only a hash", async () => {
    const rpc = vi.fn(async () => ({ data: true, error: null }));
    admin.client = { rpc };
    const { sharedLimiter } = await load();
    await sharedLimiter({ bucket: "calls:write", limit: 30, windowMs: 60_000 })("user-123");
    expect(JSON.stringify(rpc.mock.calls)).not.toContain("user-123");
  });

  it("refuses on this server's own count first, without asking the database", async () => {
    const rpc = vi.fn(async () => ({ data: true, error: null }));
    admin.client = { rpc };
    const { sharedLimiter } = await load();
    const allow = sharedLimiter({ bucket: "x", limit: 2, windowMs: 60_000 });
    expect([await allow("a"), await allow("a"), await allow("a")]).toEqual([true, true, false]);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("keeps the in-memory limit when the migration hasn't been run, the database errors or there's no server key", async () => {
    admin.client = { rpc: vi.fn(async () => ({ data: null, error: { code: "PGRST202" } })) };
    let { sharedLimiter } = await load();
    let allow = sharedLimiter({ bucket: "x", limit: 1, windowMs: 60_000 });
    expect([await allow("a"), await allow("a")]).toEqual([true, false]);

    admin.client = { rpc: vi.fn(async () => { throw new Error("down"); }) };
    ({ sharedLimiter } = await load());
    allow = sharedLimiter({ bucket: "x", limit: 1, windowMs: 60_000 });
    expect([await allow("a"), await allow("a")]).toEqual([true, false]);

    admin.client = null;
    ({ sharedLimiter } = await load());
    allow = sharedLimiter({ bucket: "x", limit: 1, windowMs: 60_000 });
    expect([await allow("a"), await allow("a")]).toEqual([true, false]);
  });

  it("allowAll stops at the first refusal, so later limits don't count the hit", async () => {
    const { allowAll } = await load();
    const later = vi.fn(async () => true);
    expect(await allowAll([[async () => false, "a"], [later, "b"]])).toBe(false);
    expect(later).not.toHaveBeenCalled();
  });

  it("rejects a limit name the database would refuse", async () => {
    const { sharedLimiter } = await load();
    expect(() => sharedLimiter({ bucket: "Bad Name", limit: 1, windowMs: 1000 })).toThrow();
  });
});
