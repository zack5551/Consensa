import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { verifyOtp, consentRows } = vi.hoisted(() => ({
  verifyOtp: vi.fn(async (): Promise<{ error: null | { code?: string; status?: number } }> => ({ error: null })),
  consentRows: vi.fn(async (): Promise<{ data: unknown }> => ({ data: [{ kind: "terms", version: "2026-11-11", given_at: "2026-11-12T00:00:00Z", withdrawn_at: null }] })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  serverSupabase: async () => ({ auth: { verifyOtp }, from: () => ({ select: () => ({ eq: consentRows }) }) }),
}));

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("@/app/api/auth/verify-code/route");
  const { NextRequest } = await import("next/server");
  return POST(new NextRequest("http://localhost/api/auth/verify-code", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }));
}

describe("POST /api/auth/verify-code", () => {
  beforeEach(() => {
    verifyOtp.mockReset().mockResolvedValue({ error: null });
    consentRows.mockReset().mockResolvedValue({ data: [{ kind: "terms", version: "2026-11-11", given_at: "2026-11-12T00:00:00Z", withdrawn_at: null }] });
    vi.resetModules(); // a fresh per-instance rate limit for each test
  });

  it("signs in with the code and goes where the link would have gone", async () => {
    const res = await post({ email: "a@example.com", code: "123 456", next: "/fr/q/boc-cut-dec-2026" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, to: "/fr/q/boc-cut-dec-2026" });
    expect(verifyOtp).toHaveBeenCalledWith({ email: "a@example.com", token: "123456", type: "email" });
  });

  it("sends people to the Terms first when they changed", async () => {
    consentRows.mockResolvedValue({ data: [{ kind: "terms", version: "2020-01-01", given_at: "2020-01-02T00:00:00Z", withdrawn_at: null }] });
    expect(await (await post({ email: "a@example.com", code: "123456", next: "/fr/today" })).json()).toEqual({ ok: true, to: "/fr/terms#accept" });
  });

  it("stays on this site for a hostile next", async () => {
    for (const next of ["//evil.com", "https://evil.com", "/en/../.."]) {
      expect(await (await post({ email: "a@example.com", code: "123456", next })).json()).toEqual({ ok: true, to: "/en/today" });
    }
  });

  it("gives one answer for a wrong, expired or used code, or an unknown address", async () => {
    for (const error of [{ code: "otp_expired", status: 403 }, { status: 400 }, { code: "user_not_found", status: 404 }]) {
      verifyOtp.mockResolvedValueOnce({ error });
      const res = await post({ email: "a@example.com", code: "000000" });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid code" });
    }
  });

  it("refuses malformed codes, bad input and other sites without asking Supabase", async () => {
    expect((await post({ email: "a@example.com", code: "12345" })).status).toBe(400);
    expect((await post({ email: "a@example.com", code: "12345a" })).status).toBe(400);
    expect((await post({ email: "nope", code: "123456" })).status).toBe(400);
    expect((await post({ email: "a@example.com", code: "123456", extra: 1 })).status).toBe(400);
    expect((await post({ email: "a@example.com", code: "123456" }, { Origin: "https://evil.example" })).status).toBe(403);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("caps guesses per address, even across callers", async () => {
    verifyOtp.mockResolvedValue({ error: { status: 403, code: "otp_expired" } });
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await post({ email: "A@example.com ", code: "000000" }, { "x-forwarded-for": `10.0.0.${i}` })).status);
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
    expect(verifyOtp).toHaveBeenCalledTimes(5);
  });

  it("passes Supabase's own rate limit on as slow down", async () => {
    verifyOtp.mockResolvedValue({ error: { status: 429, code: "over_request_rate_limit" } });
    expect((await post({ email: "a@example.com", code: "123456" })).status).toBe(429);
  });
});

describe("codeDigits", () => {
  it("keeps digits only, at most 10", async () => {
    const { codeDigits } = await import("@/components/code-entry");
    expect(codeDigits(" 123-456 ")).toBe("123456");
    expect(codeDigits("12345678901234")).toBe("1234567890");
    expect(codeDigits("abc")).toBe("");
  });
});

describe("POST /api/auth/verify-code with a phone", () => {
  beforeEach(() => {
    verifyOtp.mockReset().mockResolvedValue({ error: null });
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("checks the code from the text when phone sign-in is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "1");
    const res = await post({ phone: "514 555 1234", code: "123456" });
    expect(res.status).toBe(200);
    expect(verifyOtp).toHaveBeenCalledWith({ phone: "+15145551234", token: "123456", type: "sms" });
  });

  it("refuses a phone while phone sign-in is off, and an email and phone together", async () => {
    expect((await post({ phone: "514 555 1234", code: "123456" })).status).toBe(400);
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "1");
    expect((await post({ phone: "514 555 1234", email: "a@example.com", code: "123456" })).status).toBe(400);
    expect((await post({ phone: "212 555 1234", code: "123456" })).status).toBe(400);
    expect(verifyOtp).not.toHaveBeenCalled();
  });
});
