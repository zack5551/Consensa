import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// AWS's published SigV4 test suite ("get-vanilla" and "post-vanilla"): same key, date, region and service.
const credentials = { accessKeyId: "AKIDEXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY" };
const base = { host: "example.amazonaws.com", headers: {}, body: "", region: "us-east-1", service: "service", credentials, now: new Date("2015-08-30T12:36:00Z") };

describe("signRequest", () => {
  it("matches AWS's get-vanilla vector", async () => {
    const { signRequest } = await import("@/lib/server/aws-sigv4");
    expect(signRequest({ ...base, method: "GET" }).authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31",
    );
  });

  it("matches AWS's post-vanilla vector", async () => {
    const { signRequest } = await import("@/lib/server/aws-sigv4");
    expect(signRequest({ ...base, method: "POST" }).authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5da7c1a2acd57cee7505fc6676e4e544621c30862966e37dddb68e92efbe5d6b",
    );
  });

  it("signs the extra headers and the session token, and leaves host out of the headers to send", async () => {
    const { signRequest } = await import("@/lib/server/aws-sigv4");
    const out = signRequest({ ...base, method: "POST", headers: { "Content-Type": "application/x-amz-json-1.0" }, body: "{}", credentials: { ...credentials, sessionToken: "tok" } });
    expect(out.authorization).toContain("SignedHeaders=content-type;host;x-amz-date;x-amz-security-token,");
    expect(out["x-amz-security-token"]).toBe("tok");
    expect(out.host).toBeUndefined();
  });
});
