import { beforeEach, describe, expect, it, vi } from "vitest";

const { exchangeCodeForSession, consentRows } = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(async (): Promise<{ error: null | { message: string } }> => ({ error: null })),
  consentRows: vi.fn(async () => ({ data: [{ kind: "terms", version: "2026-11-11", given_at: "2026-11-12T00:00:00Z", withdrawn_at: null }] })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  serverSupabase: async () => ({ auth: { exchangeCodeForSession }, from: () => ({ select: () => ({ eq: consentRows }) }) }),
}));

async function get(query: string) {
  const { GET } = await import("@/app/api/auth/callback/route");
  const { NextRequest } = await import("next/server");
  return GET(new NextRequest(`https://cansensus.test/api/auth/callback?${query}`));
}

describe("GET /api/auth/callback", () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
  });

  it("lands on the question the person came from", async () => {
    const res = await get("code=abc&next=/en/q/boc-cut-dec-2026");
    expect(res.headers.get("location")).toBe("https://cansensus.test/en/q/boc-cut-dec-2026");
  });

  it("stays on this site for every hostile next", async () => {
    for (const next of ["//evil.com", "/\\evil.com", "https://evil.com", "/en/../..", "/%2F%2Fevil.com", "/\t/evil.com", "/en\r\nSet-Cookie:x=1"]) {
      const res = await get(`code=abc&next=${encodeURIComponent(next)}`);
      expect(res.headers.get("location")).toBe("https://cansensus.test/en/today");
    }
  });

  it("keeps next on the expired-link page, so a new link still lands there", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
    expect((await get("code=abc&next=/fr/q/x")).headers.get("location")).toBe("https://cansensus.test/fr/sign-in?link=expired&next=/fr/q/x");
    expect((await get("code=abc&next=/fr/q/x?utm_source=a")).headers.get("location")).toBe("https://cansensus.test/fr/sign-in?link=expired");
  });
});

describe("GET /api/auth/callback after Google", () => {
  it("sends a Google address with no account to sign-in, with a way to sign up", async () => {
    const res = await get("via=google&next=/fr/q/x&error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed");
    expect(res.headers.get("location")).toBe("https://cansensus.test/fr/sign-in?link=google-no-account&next=/fr/q/x");
  });

  it("names any other Google failure, and leaves email-link errors as expired", async () => {
    expect((await get("via=google&error=server_error")).headers.get("location")).toBe("https://cansensus.test/en/sign-in?link=google-failed&next=/en/today");
    expect((await get("error=access_denied&error_code=otp_expired")).headers.get("location")).toBe("https://cansensus.test/en/sign-in?link=expired&next=/en/today");
  });
});
