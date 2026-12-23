import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { botCheck, signInWithOtp, resend, createUser } = vi.hoisted(() => ({
  resend: vi.fn(async (): Promise<{ error: null | { code?: string; status?: number } }> => ({ error: null })),
  createUser: vi.fn(async (): Promise<{ error: null | { code?: string; status?: number } }> => ({ error: null })),
  botCheck: vi.fn<(p: string | null) => Promise<"pass" | "fail" | "skipped">>(async () => "skipped"),
  signInWithOtp: vi.fn(async (): Promise<{ error: null | { code?: string; status?: number } }> => ({ error: null })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/bot-check", () => ({ verifyBotCheck: (p: string | null) => botCheck(p) }));
vi.mock("@/lib/supabase/server", () => ({ serverSupabase: async () => ({ auth: { signInWithOtp, resend } }) }));
vi.mock("@/lib/supabase/admin", () => ({ adminSupabase: () => ({ auth: { admin: { createUser } } }) }));

const data = { consentVersion: "2026-11-11", locale: "fr", adult: true, terms: true, region: "QC", topics: [], dataLicensing: false, analytics: false, marketing: false };

async function post(body: unknown, headers: Record<string, string> = {}) {
  const { POST } = await import("@/app/api/auth/sign-up/route");
  const { NextRequest } = await import("next/server");
  return POST(new NextRequest("http://localhost/api/auth/sign-up", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }));
}

describe("POST /api/auth/sign-up", () => {
  beforeEach(() => {
    botCheck.mockReset().mockResolvedValue("skipped");
    signInWithOtp.mockClear();
    resend.mockClear();
    createUser.mockReset().mockResolvedValue({ error: null });
    vi.resetModules(); // a fresh per-instance rate limit for each test
  });

  it("answers 403 bot check and creates nothing when the check fails", async () => {
    botCheck.mockResolvedValue("fail");
    const res = await post({ email: "a@example.com", data, altcha: "bad" });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "bot check" });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("sends the link after a pass or a skipped check, with the callback on this site", async () => {
    for (const verdict of ["pass", "skipped"] as const) {
      botCheck.mockResolvedValue(verdict);
      expect((await post({ email: "a@example.com", data, altcha: "x" })).status).toBe(200);
    }
    expect(resend).toHaveBeenCalledTimes(2);
    expect(resend).toHaveBeenCalledWith({ type: "signup", email: "a@example.com", options: { emailRedirectTo: "http://localhost/api/auth/callback?next=/fr/today" } });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("refuses bad input and other sites", async () => {
    expect((await post({ email: "nope", data })).status).toBe(400);
    expect((await post({ email: "a@example.com", data: { ...data, adult: false } })).status).toBe(400);
    expect((await post({ email: "a@example.com", data }, { Origin: "https://evil.example" })).status).toBe(403);
    expect(signInWithOtp).not.toHaveBeenCalled();
    expect(resend).not.toHaveBeenCalled();
  });

  it("refuses a throwaway address before any account is made", async () => {
    const res = await post({ email: "someone@mailinator.com", data });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "disposable" });
    expect(createUser).not.toHaveBeenCalled();
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("points the link at the fixed site address when it is set", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://cansensus.test/");
    resend.mockClear();
    await post({ email: "a@example.com", data });
    expect(resend).toHaveBeenCalledWith({ type: "signup", email: "a@example.com", options: { emailRedirectTo: "https://cansensus.test/api/auth/callback?next=/fr/today" } });
    vi.unstubAllEnvs();
  });

  it("answers ok for every Supabase error except a rate limit, and logs only the code", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const error of [{ code: "user_already_exists", status: 422 }, { code: "email_address_invalid", status: 400 }, { status: 500 }]) {
      resend.mockResolvedValueOnce({ error });
      const res = await post({ email: "private@example.com", data });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
    }
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private@example.com");
    warn.mockRestore();
  });

  it("answers a generic 429 for a rate limit", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const error of [{ code: "over_email_send_rate_limit", status: 429 }, { code: "over_request_rate_limit" }]) {
      resend.mockResolvedValueOnce({ error });
      const res = await post({ email: "a@example.com", data });
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: "slow down" });
    }
  });

  it("lands the link back on the page the person came from", async () => {
    await post({ email: "a@example.com", data, next: "/fr/q/boc-cut-dec-2026" });
    expect(resend).toHaveBeenCalledWith({ type: "signup", email: "a@example.com", options: { emailRedirectTo: "http://localhost/api/auth/callback?next=/fr/q/boc-cut-dec-2026" } });
  });

  it("never trusts next from the browser: anything unsafe lands on today", async () => {
    for (const next of ["//evil.com", "/\\evil.com", "https://evil.com", "/en/../..", "/en/%2F%2Fevil.com", "/en/q/x\r\nLocation: //evil.com", "/en/q/x?utm_source=a&next=//evil.com", "/de/q/x"]) {
      expect((await post({ email: "a@example.com", data, next })).status).toBe(200);
    }
    expect(resend).toHaveBeenCalledTimes(8);
    for (const [arg] of resend.mock.calls as unknown as [{ options: { emailRedirectTo: string } }][]) {
      expect(arg.options.emailRedirectTo).toBe("http://localhost/api/auth/callback?next=/fr/today");
    }
  });

  it("refuses a next that is too long or not a string, before creating anything", async () => {
    expect((await post({ email: "a@example.com", data, next: `/fr/q/${"a".repeat(600)}` })).status).toBe(400);
    expect((await post({ email: "a@example.com", data, next: 42 })).status).toBe(400);
    expect(createUser).not.toHaveBeenCalled();
    expect(signInWithOtp).not.toHaveBeenCalled();
    expect(resend).not.toHaveBeenCalled();
  });

  it("creates the account on the server, with the consent metadata, then sends the confirm email (works with public sign-up off)", async () => {
    await post({ email: "a@example.com", data });
    expect(createUser).toHaveBeenCalledWith({ email: "a@example.com", email_confirm: false, user_metadata: expect.objectContaining({ adult: true, terms: true, locale: "fr" }) });
    expect(resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "a@example.com" }));
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("treats an existing address like a new one: same answer, a sign-in email that can't create an account", async () => {
    createUser.mockResolvedValueOnce({ error: { code: "email_exists", status: 422 } });
    const res = await post({ email: "a@example.com", data });
    expect(await res.json()).toEqual({ ok: true });
    expect(signInWithOtp).toHaveBeenCalledWith({ email: "a@example.com", options: expect.objectContaining({ shouldCreateUser: false }) });
    expect(resend).not.toHaveBeenCalled();
  });

  it("sends the confirm email again for an existing address that was never confirmed", async () => {
    createUser.mockResolvedValueOnce({ error: { code: "email_exists", status: 422 } });
    signInWithOtp.mockResolvedValueOnce({ error: { code: "signup_disabled", status: 422 } });
    expect(await (await post({ email: "a@example.com", data })).json()).toEqual({ ok: true });
    expect(resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "a@example.com" }));
  });

  it("answers ok without a link when the account can't be created, and slow down on a rate limit", async () => {
    createUser.mockResolvedValueOnce({ error: { code: "unexpected_failure", status: 500 } });
    expect(await (await post({ email: "a@example.com", data })).json()).toEqual({ ok: true });
    expect(signInWithOtp).not.toHaveBeenCalled();
    expect(resend).not.toHaveBeenCalled();
    createUser.mockResolvedValueOnce({ error: { code: "over_request_rate_limit", status: 429 } });
    expect((await post({ email: "a@example.com", data })).status).toBe(429);
  });

  it("creates nothing when the bot check fails", async () => {
    botCheck.mockResolvedValue("fail");
    await post({ email: "a@example.com", data, altcha: "bad" });
    expect(createUser).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/sign-up with a phone", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "1");
    botCheck.mockReset().mockResolvedValue("pass");
    signInWithOtp.mockReset().mockResolvedValue({ error: null });
    resend.mockReset().mockResolvedValue({ error: null });
    createUser.mockReset().mockResolvedValue({ error: null });
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("refuses a phone sign-up while the bot check key isn't set, and makes no account", async () => {
    botCheck.mockResolvedValue("skipped");
    expect((await post({ phone: "514 555 1234", data })).status).toBe(403);
    expect(createUser).not.toHaveBeenCalled();
  });

  it("makes the account with the phone, marketing always off, and texts the confirm code", async () => {
    const res = await post({ phone: "514 555 1234", data: { ...data, marketing: true }, altcha: "x" });
    expect(res.status).toBe(200);
    expect(createUser).toHaveBeenCalledWith({ phone: "+15145551234", phone_confirm: false, user_metadata: { ...data, marketing: false } });
    expect(resend).toHaveBeenCalledWith({ type: "sms", phone: "+15145551234" });
  });

  it("texts a sign-in code when the number already has an account", async () => {
    createUser.mockResolvedValue({ error: { code: "phone_exists", status: 422 } });
    expect((await post({ phone: "514 555 1234", data })).status).toBe(200);
    expect(signInWithOtp).toHaveBeenCalledWith({ phone: "+15145551234", options: { shouldCreateUser: false, channel: "sms" } });
  });

  it("refuses a phone while it's off, a foreign number, both contacts, and a failed bot check", async () => {
    expect((await post({ phone: "212 555 1234", data })).status).toBe(400);
    expect((await post({ phone: "514 555 1234", email: "a@example.com", data })).status).toBe(400);
    botCheck.mockResolvedValue("fail");
    expect((await post({ phone: "514 555 1234", data })).status).toBe(403);
    vi.stubEnv("NEXT_PUBLIC_SIGNIN_PHONE", "");
    vi.resetModules();
    expect((await post({ phone: "514 555 1234", data })).status).toBe(400);
    expect(createUser).not.toHaveBeenCalled();
  });
});
