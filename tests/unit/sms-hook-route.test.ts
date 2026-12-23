import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendText } = vi.hoisted(() => ({ sendText: vi.fn(async (): Promise<{ ok: true } | { ok: false; code: string }> => ({ ok: true })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/aws-sms", () => ({ sendText, smsConfigured: () => true }));

const rawSecret = Buffer.from("a-test-secret-of-32-bytes-long!!").toString("base64");
const secret = `v1,whsec_${rawSecret}`;

function signed(body: string, at = Math.floor(Date.now() / 1000), key = rawSecret) {
  const id = "msg_1";
  const sig = createHmac("sha256", Buffer.from(key, "base64")).update(`${id}.${at}.${body}`).digest("base64");
  return { "webhook-id": id, "webhook-timestamp": String(at), "webhook-signature": `v1,${sig}` };
}

async function post(payload: unknown, headers?: Record<string, string>) {
  const body = JSON.stringify(payload);
  const { POST } = await import("@/app/api/auth/sms-hook/route");
  const { NextRequest } = await import("next/server");
  return POST(new NextRequest("http://localhost/api/auth/sms-hook", { method: "POST", headers: { "Content-Type": "application/json", ...(headers ?? signed(body)) }, body }));
}

const hook = (phone = "15145551234", locale = "fr") => ({ user: { id: "u", phone, user_metadata: { locale } }, sms: { otp: "123456" } });

describe("POST /api/auth/sms-hook", () => {
  beforeEach(() => {
    vi.stubEnv("SEND_SMS_HOOK_SECRET", secret);
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://cansensus.ca");
    sendText.mockReset().mockResolvedValue({ ok: true });
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("texts the code from Montréal, in the person's language, with the autofill line", async () => {
    const res = await post(hook());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    expect(sendText).toHaveBeenCalledWith("+15145551234", "Votre code CANsensus est 123456. Il sert une seule fois. Pas de demande de votre part? Ignorez ce texto.\n\n@cansensus.ca #123456");
  });

  it("refuses a request Supabase didn't sign, a stale one, and one signed with another key", async () => {
    const body = JSON.stringify(hook());
    expect((await post(hook(), { ...signed(body), "webhook-signature": "v1,AAAA" })).status).toBe(401);
    expect((await post(hook(), signed(body, Math.floor(Date.now() / 1000) - 600))).status).toBe(401);
    expect((await post(hook(), signed(body, undefined, Buffer.from("another-secret-of-32-bytes-long!").toString("base64")))).status).toBe(401);
    expect((await post(hook(), {})).status).toBe(401);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("texts the number Supabase names, and never sends a code that would prove a new number for an account", async () => {
    const own = hook();
    expect((await post({ ...own, sms: { otp: "123456", phone: "15145559876", sms_type: "phone_change" } })).status).toBe(400);
    expect(sendText).not.toHaveBeenCalled();
    expect((await post({ ...own, sms: { otp: "123456", phone: "15145559876", sms_type: "sms" } })).status).toBe(200);
    expect(sendText).toHaveBeenCalledWith("+15145559876", expect.any(String));
  });

  it("sends nothing outside Canada", async () => {
    expect((await post(hook("442079460958"))).status).toBe(400);
    expect((await post(hook("12125551234"))).status).toBe(400);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("caps texts per number", async () => {
    for (let i = 0; i < 3; i++) expect((await post(hook())).status).toBe(200);
    expect((await post(hook())).status).toBe(429);
    expect(sendText).toHaveBeenCalledTimes(3);
  });

  it("keeps 30 texts a day for new numbers and 20 for existing accounts, so one side can't use up the other's", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (let i = 0; i < 30; i++) expect((await post(hook(`1514555${String(1000 + i)}`))).status).toBe(200);
    expect((await post(hook("15145559999"))).status).toBe(429);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("sms daily cap reached"));
    const confirmed = (phone: string) => ({ ...hook(phone), user: { ...hook(phone).user, phone_confirmed_at: "2026-12-01T00:00:00Z" } });
    for (let i = 0; i < 20; i++) expect((await post(confirmed(`1438555${String(1000 + i)}`))).status).toBe(200);
    expect((await post(confirmed("14385559999"))).status).toBe(429);
    expect(sendText).toHaveBeenCalledTimes(50);
    warn.mockRestore();
  });

  it("is off without its secret, and reports a failed send without the number", async () => {
    sendText.mockResolvedValue({ ok: false, code: "ValidationException" });
    const res = await post(hook());
    expect(res.status).toBe(502);
    vi.stubEnv("SEND_SMS_HOOK_SECRET", "");
    vi.resetModules();
    expect((await post(hook())).status).toBe(503);
  });
});
