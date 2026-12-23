import "server-only";
import { signRequest } from "./aws-sigv4";

/**
 * One text through AWS End User Messaging SMS, in Montréal (ca-central-1) and nowhere else, so the number and the
 * code stay in Canada (CLAUDE.md rule 7). Off until the AWS keys are set in Vercel: without them `smsConfigured()`
 * is false and nothing is sent.
 *
 * Env (server only, Vercel type Secret for the keys):
 * - AWS_SMS_ACCESS_KEY_ID, AWS_SMS_SECRET_ACCESS_KEY: an IAM user whose only permission is
 *   sms-voice:SendTextMessage (docs/accounts/phone-sign-in.md has the policy).
 * - AWS_SMS_ORIGINATION: the Canadian long code ("+1…") or its ARN.
 * - AWS_SMS_PROTECT_CONFIGURATION_ID (optional): the protect configuration that blocks every country but Canada.
 */
export const SMS_REGION = "ca-central-1";
const HOST = `sms-voice.${SMS_REGION}.amazonaws.com`;

type SmsEnv = { accessKeyId: string; secretAccessKey: string; origination: string; protectId?: string };

function smsEnv(): SmsEnv | null {
  const accessKeyId = process.env.AWS_SMS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SMS_SECRET_ACCESS_KEY?.trim();
  const origination = process.env.AWS_SMS_ORIGINATION?.trim();
  if (!accessKeyId || !secretAccessKey || !origination) return null;
  const protectId = process.env.AWS_SMS_PROTECT_CONFIGURATION_ID?.trim() || undefined;
  return { accessKeyId, secretAccessKey, origination, protectId };
}

export const smsConfigured = () => smsEnv() !== null;

export type SmsResult = { ok: true } | { ok: false; code: string };

/** Sends `body` to `to` (E.164) as a one-time password text. Never throws; the error code is safe to log (no number, no code). */
export async function sendText(to: string, body: string, fetcher: typeof fetch = fetch): Promise<SmsResult> {
  const env = smsEnv();
  if (!env) return { ok: false, code: "sms_not_configured" };
  const payload = JSON.stringify({
    DestinationPhoneNumber: to,
    OriginationIdentity: env.origination,
    MessageBody: body,
    MessageType: "TRANSACTIONAL",
    // A code is useless after a few minutes, so a text that can't be delivered by then is dropped, not sent late.
    TimeToLive: 300,
    ...(env.protectId ? { ProtectConfigurationId: env.protectId } : {}),
  });
  const headers = signRequest({
    method: "POST",
    host: HOST,
    headers: { "content-type": "application/x-amz-json-1.0", "x-amz-target": "PinpointSMSVoiceV2.SendTextMessage" },
    body: payload,
    region: SMS_REGION,
    service: "sms-voice",
    credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey },
  });
  try {
    const res = await fetcher(`https://${HOST}/`, { method: "POST", headers, body: payload, signal: AbortSignal.timeout(8_000) });
    if (res.ok) return { ok: true };
    // AWS names the error in the body ("__type": "…#ValidationException"); keep only that name.
    const type = ((await res.json().catch(() => null)) as { __type?: string } | null)?.__type ?? "";
    return { ok: false, code: (type.split("#").pop() || `http_${res.status}`).replace(/[^A-Za-z0-9_]/g, "").slice(0, 60) };
  } catch {
    return { ok: false, code: "network" };
  }
}
