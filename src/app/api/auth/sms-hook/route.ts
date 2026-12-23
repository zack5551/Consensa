import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDictionary } from "@/i18n/get-dictionary";
import { canadianPhone } from "@/lib/phone";
import { sendText, smsConfigured } from "@/lib/server/aws-sms";
import { logErrorCode } from "@/lib/server/error-code-log";
import { allowAll, sharedLimiter } from "@/lib/server/shared-limit";
import { verifyWebhook } from "@/lib/server/webhook-signature";
import { siteUrl } from "@/lib/site-url";
import { emailHash, noStore } from "@/lib/supabase/account-server";
import { fill } from "@/lib/text";

/**
 * Supabase Auth's "Send SMS hook": Supabase makes the code, signs this request, and we send the text from Montréal
 * through AWS (`sendText`), so phone numbers and codes never pass through a US texting company. Off twice over: it
 * does nothing until Supabase is pointed at it (Authentication → Hooks) and the AWS keys and hook secret are set.
 *
 * Env: SEND_SMS_HOOK_SECRET (the "v1,whsec_…" secret Supabase shows for the hook, Vercel type Secret).
 */
export const dynamic = "force-dynamic";

const payloadSchema = z.object({
  user: z.object({ phone: z.string().max(20), phone_confirmed_at: z.string().max(40).nullable().optional(), user_metadata: z.object({ locale: z.string().max(5).optional() }).passthrough().optional() }).passthrough(),
  // `sms.phone` is the number Supabase wants the code sent to; `user.phone` is the account's current one.
  sms: z.object({ otp: z.string().regex(/^\d{4,10}$/), phone: z.string().max(20).optional(), sms_type: z.string().max(40).optional() }).passthrough(),
});

/**
 * Texts cost money, so whatever Supabase's own limits say: a number gets at most 3 a quarter hour and 6 a day, and
 * the whole site sends at most SMS_DAILY_CAP a day (UTC). That cap is split (AEGIS, 2026-12-23): SMS_NEW_DAILY for
 * numbers that aren't confirmed yet (sign-ups) and SMS_EXISTING_DAILY kept for accounts that are, so someone making
 * up new numbers can't use every text and lock existing people out of signing in. The counts live in the database (`sharedLimiter`), so a
 * restart doesn't reset them. Every text goes through this hook, including a code someone asks Supabase for
 * directly with the public key, so these limits hold on that route too. Keyed by a hash of the number, never the number.
 */
const SMS_NEW_DAILY = 30;
const SMS_EXISTING_DAILY = 20;
const SMS_DAILY_CAP = SMS_NEW_DAILY + SMS_EXISTING_DAILY;
const DAY_MS = 24 * 60 * 60_000;
const allowShort = sharedLimiter({ bucket: "sms:number:15m", limit: 3, windowMs: 15 * 60_000 });
const allowDay = sharedLimiter({ bucket: "sms:number:day", limit: 6, windowMs: DAY_MS });
const allowNew = sharedLimiter({ bucket: "sms:new:day", limit: SMS_NEW_DAILY, windowMs: DAY_MS });
const allowExisting = sharedLimiter({ bucket: "sms:existing:day", limit: SMS_EXISTING_DAILY, windowMs: DAY_MS });

/** Supabase reads `error.message` from a non-2xx answer and shows the person a generic failure. */
const fail = (status: number, message: string) => NextResponse.json({ error: { http_code: status, message } }, { status, headers: noStore });

export async function POST(request: NextRequest) {
  const secret = process.env.SEND_SMS_HOOK_SECRET;
  if (!secret || !smsConfigured()) return fail(503, "texting is off");
  const body = await request.text();
  if (body.length > 20_000 || !verifyWebhook(secret, request.headers, body)) return fail(401, "bad signature");
  const parsed = payloadSchema.safeParse(parseJson(body));
  if (!parsed.success) return fail(400, "bad payload");
  // We offer no "change my number": a phone_change code would prove a new number, so it is refused outright
  // (AEGIS, 2026-12-23). Otherwise the code goes to the number Supabase names, never assumed to be the account's own.
  if (parsed.data.sms.sms_type === "phone_change") return fail(400, "number changes are off");
  const to = canadianPhone(parsed.data.sms.phone ?? parsed.data.user.phone);
  // Only Canadian numbers: the form checks too, and AWS blocks other countries, but a hook call is the last place it can stop for free.
  if (!to) return fail(400, "canadian numbers only");
  const key = emailHash(`tel:${to}`);
  if (!(await allowAll([[allowShort, key], [allowDay, key]]))) return fail(429, "too many texts");
  // The site-wide share goes last, so a number that is already over its own limit doesn't use up everyone's texts.
  const existing = Boolean(parsed.data.user.phone_confirmed_at);
  if (!(await (existing ? allowExisting : allowNew)("all"))) {
    logErrorCode("sms daily cap reached", existing ? `existing accounts (${SMS_EXISTING_DAILY} of ${SMS_DAILY_CAP})` : `new numbers (${SMS_NEW_DAILY} of ${SMS_DAILY_CAP})`);
    return fail(429, "too many texts");
  }

  const locale = parsed.data.user.user_metadata?.locale === "fr" ? "fr" : "en";
  const host = new URL(siteUrl()).host;
  const text = fill(getDictionary(locale).signIn.phone.sms, { code: parsed.data.sms.otp, host });
  const sent = await sendText(to, text);
  if (!sent.ok) {
    logErrorCode("sms send failed", sent.code);
    return fail(502, "text not sent");
  }
  return NextResponse.json({}, { headers: noStore });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
