import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { botCheck, signInWithOtp } = vi.hoisted(() => ({
  botCheck: vi.fn<(p: string | null) => Promise<"pass" | "fail" | "skipped">>(async () => "skipped"),
  signInWithOtp: vi.fn(async (): Promise<{ error: null | { code?: string; status?: number } }> => ({ error: null })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/bot-check", () => ({ verifyBotCheck: (p: string | null) => botCheck(p) }));
vi.mock("@/lib/supabase/server", () => ({ serverSupabase: async () => ({ auth: { signInWithOtp } }) }));

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("@/app/api/auth/phone/route");
  const { NextRequest } = await import("next/server");
  return POST(new NextRequest("http://localhost/api/auth/phone", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }));
}

describe("POST /api/auth/phone", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "1");
    botCheck.mockReset().mockResolvedValue("skipped");
    signInWithOtp.mockReset().mockResolvedValue({ error: null });
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is off until zack turns phone sign-in on", async () => {
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "");
    expect((await post({ phone: "514 555 1234" })).status).toBe(404);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("texts a sign-in code to an existing account only, never making one", async () => {
    expect((await post({ phone: "(514) 555-1234", altcha: "x" })).status).toBe(200);
    expect(signInWithOtp).toHaveBeenCalledWith({ phone: "+15145551234", options: { shouldCreateUser: false, channel: "sms" } });
  });

  it("answers an unknown number like a known one", async () => {
    signInWithOtp.mockResolvedValue({ error: { code: "otp_disabled", status: 422 } });
    expect((await post({ phone: "514 555 1234" })).status).toBe(200);
  });

  it("refuses non-Canadian numbers, other sites and failed bot checks before any text", async () => {
    expect((await post({ phone: "212 555 1234" })).status).toBe(400);
    expect((await post({ phone: "514 555 1234" }, { Origin: "https://evil.example" })).status).toBe(403);
    botCheck.mockResolvedValue("fail");
    expect((await post({ phone: "514 555 1234" })).status).toBe(403);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("caps asks per number", async () => {
    for (let i = 0; i < 3; i++) expect((await post({ phone: "514 555 1234" })).status).toBe(200);
    expect((await post({ phone: "514-555-1234" })).status).toBe(429);
    expect(signInWithOtp).toHaveBeenCalledTimes(3);
  });
});
