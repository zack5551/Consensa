import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("sendText", () => {
  beforeEach(() => {
    vi.stubEnv("AWS_SMS_ACCESS_KEY_ID", "AKIDEXAMPLE");
    vi.stubEnv("AWS_SMS_SECRET_ACCESS_KEY", "secret");
    vi.stubEnv("AWS_SMS_ORIGINATION", "+15145550000");
    vi.stubEnv("AWS_SMS_PROTECT_CONFIGURATION_ID", "protect-ca-only");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("posts one signed SendTextMessage to Montréal and nowhere else", async () => {
    const { sendText } = await import("@/lib/server/aws-sms");
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendText("+15145551234", "code 123456", fetcher as unknown as typeof fetch)).toEqual({ ok: true });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://sms-voice.ca-central-1.amazonaws.com/");
    expect(init.headers["x-amz-target"]).toBe("PinpointSMSVoiceV2.SendTextMessage");
    expect(init.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/ca-central-1\/sms-voice\/aws4_request, /);
    expect(JSON.parse(init.body as string)).toEqual({
      DestinationPhoneNumber: "+15145551234",
      OriginationIdentity: "+15145550000",
      MessageBody: "code 123456",
      MessageType: "TRANSACTIONAL",
      TimeToLive: 300,
      ProtectConfigurationId: "protect-ca-only",
    });
  });

  it("returns only AWS's error name, and nothing is sent without keys", async () => {
    const { sendText } = await import("@/lib/server/aws-sms");
    const refused = vi.fn(async () => new Response(JSON.stringify({ __type: "com.amazonaws#AccessDeniedException", message: "+15145551234" }), { status: 400 }));
    expect(await sendText("+15145551234", "x", refused as unknown as typeof fetch)).toEqual({ ok: false, code: "AccessDeniedException" });
    vi.stubEnv("AWS_SMS_SECRET_ACCESS_KEY", "");
    const never = vi.fn();
    expect(await sendText("+15145551234", "x", never as unknown as typeof fetch)).toEqual({ ok: false, code: "sms_not_configured" });
    expect(never).not.toHaveBeenCalled();
  });
});
