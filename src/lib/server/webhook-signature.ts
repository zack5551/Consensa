import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Checks a Standard Webhooks signature (standardwebhooks.com), the scheme Supabase Auth uses to sign its hooks:
 * HMAC-SHA256 over "id.timestamp.body" with the base64 secret after "v1,whsec_", sent as "v1,<base64>" (several may be
 * listed, space-separated, while a secret is being rotated). A request older or newer than 5 minutes is refused, so a
 * captured one can't be replayed later.
 */
export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;

export function verifyWebhook(secret: string, headers: Headers, body: string, now = Date.now()): boolean {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  if (key.length < 16) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`, "utf8").digest();
  return signatures.split(" ").some((entry) => {
    const [version, value] = entry.split(",", 2);
    if (version !== "v1" || !value) return false;
    const given = Buffer.from(value, "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
