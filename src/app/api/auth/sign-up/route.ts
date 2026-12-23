import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { logErrorCode } from "@/lib/server/error-code-log";
import { verifyBotCheck } from "@/lib/server/bot-check";
import { noStore, sameOrigin } from "@/lib/supabase/account-server";
import { MAX_NEXT_LENGTH, signupMetadataSchema } from "@/lib/supabase/config";
import { landingPath } from "@/lib/return-path";
import { serverSupabase } from "@/lib/supabase/server";
import { adminSupabase } from "@/lib/supabase/admin";
import { callerIp } from "@/lib/server/proxy-check";
import { sharedLimiter } from "@/lib/server/shared-limit";
import { isDisposableEmail } from "@/lib/server/disposable-email";
import { canadianPhone } from "@/lib/phone";
import { phoneSignInEnabled } from "@/lib/sign-in-options";
import { emailHash } from "@/lib/supabase/account-server";

const bodySchema = z.object({ email: z.string().trim().email().max(254).optional(), phone: z.string().max(40).optional(), data: signupMetadataSchema, altcha: z.string().max(4096).nullable().optional(), next: z.string().max(MAX_NEXT_LENGTH).optional() }).strict();

/** At most 10 sign-up attempts a minute per caller, counted in the database. The address is never logged or stored: the counter holds only a hash. */
const allowSignUp = sharedLimiter({ bucket: "sign-up:caller", limit: 10, windowMs: 60_000 });
/** Texts cost money: at most 3 sign-up texts a quarter hour per number (by hash, never the number). */
const allowNumber = sharedLimiter({ bucket: "sign-up:number", limit: 3, windowMs: 15 * 60_000 });

/**
 * Sign-up goes through here so the bot check is verified on the server before Supabase creates the account (the
 * browser can't skip it). The server sends the sign-in link with the same options the browser used to; the code
 * verifier cookie is set on this response, so the link still completes at /api/auth/callback.
 */
/** The site the email link points at: the fixed site address when set, else the domain that served this request. Never localhost on Vercel. */
function linkOrigin(request: NextRequest): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  if (!(await allowSignUp(callerIp(request.headers, Boolean(process.env.VERCEL)) ?? "unknown"))) return NextResponse.json({ error: "slow down" }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400, headers: noStore });
  if (parsed.data.phone !== undefined) return phoneSignUp(request, parsed.data.phone, parsed.data);
  if (parsed.data.email === undefined) return NextResponse.json({ error: "invalid" }, { status: 400, headers: noStore });
  // A throwaway address never gets an account. Checked against our own copy of the list; nothing is sent anywhere.
  // Saying so reveals nothing about who has an account: the list is public.
  if (isDisposableEmail(parsed.data.email)) return NextResponse.json({ error: "disposable" }, { status: 400, headers: noStore });
  const supabase = await serverSupabase();
  if (!supabase) return NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore });
  if ((await verifyBotCheck(parsed.data.altcha ?? null)) === "fail") return NextResponse.json({ error: "bot check" }, { status: 403, headers: noStore });

  const admin = adminSupabase();
  if (!admin) return NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore });

  const { data } = parsed.data;
  const email = parsed.data.email;
  // Where the link lands: the page the person came from when it passes returnPath, else today. Never the raw client value.
  const next = landingPath(data.locale, parsed.data.next);
  // Accounts are created only here, after the bot check, with the server key. Public sign-up is turned off in Supabase,
  // so the publishable key can only send links to accounts that already exist. The sign-up trigger still checks
  // adult and terms in the metadata, so it stays the gate.
  const created = await admin.auth.admin.createUser({ email, email_confirm: false, user_metadata: data });
  if (created.error && !isExisting(created.error)) {
    logErrorCode("sign-up create failed", created.error.code ?? created.error.status);
    if (isRateLimit(created.error)) return slowDown();
    return NextResponse.json({ ok: true }, { headers: noStore });
  }

  const emailRedirectTo = `${linkOrigin(request)}/api/auth/callback?next=${next}`;
  // A new account isn't confirmed yet, and with public sign-up off Supabase refuses a sign-in code for it
  // (signup_disabled), so nothing would be sent. The confirm-signup email ("resend", type signup) still goes out
  // with sign-up off, and its code works on /api/auth/verify-code like a sign-in code. An address that already has
  // an account gets the sign-in email; if that account was never confirmed, it falls back to the confirm email.
  const isNew = !created.error;
  let { error } = isNew ? await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo } }) : await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo } });
  if (!isNew && error?.code === "signup_disabled") ({ error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo } }));
  if (error) {
    // Only the code is logged, never the address. A rate limit gets a generic answer; every other error looks like success,
    // so nobody can use this route to find out which addresses have accounts.
    logErrorCode("sign-up link failed", error.code ?? error.status);
    if (isRateLimit(error)) return slowDown();
  }
  return NextResponse.json({ ok: true }, { headers: noStore });
}

/**
 * Sign-up with a Canadian cell instead of an email, when phone sign-in is on. Same gates as email: bot check first,
 * then the account is made here with the server key, and the database trigger still checks 18+ and terms. Marketing
 * email consent is always off for a phone account: there's no address to write to. The code goes by text (Supabase's
 * Send SMS hook → /api/auth/sms-hook → AWS in Montréal) and is typed on the same screen.
 */
async function phoneSignUp(request: NextRequest, raw: string, body: z.infer<typeof bodySchema>) {
  if (!phoneSignInEnabled() || body.email !== undefined) return NextResponse.json({ error: "invalid" }, { status: 400, headers: noStore });
  const phone = canadianPhone(raw);
  if (!phone) return NextResponse.json({ error: "invalid phone" }, { status: 400, headers: noStore });
  if (!(await allowNumber(emailHash(`tel:${phone}`)))) return slowDown();
  const supabase = await serverSupabase();
  const admin = adminSupabase();
  if (!supabase || !admin) return NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore });
  // Texts cost money, so phone sign-up needs a bot check that really ran: with no ALTCHA_HMAC_KEY ("skipped") it is
  // refused (AEGIS, 2026-12-23). Email sign-up still works without the key.
  const verdict = await verifyBotCheck(body.altcha ?? null);
  if (verdict === "fail") return NextResponse.json({ error: "bot check" }, { status: 403, headers: noStore });
  if (verdict !== "pass") {
    logErrorCode("phone sign-up refused", "bot check key not set");
    return NextResponse.json({ error: "bot check off" }, { status: 403, headers: noStore });
  }

  const created = await admin.auth.admin.createUser({ phone, phone_confirm: false, user_metadata: { ...body.data, marketing: false } });
  if (created.error && !isExisting(created.error) && created.error.code !== "phone_exists") {
    logErrorCode("phone sign-up create failed", created.error.code ?? created.error.status);
    if (isRateLimit(created.error)) return slowDown();
    return NextResponse.json({ ok: true }, { headers: noStore });
  }
  // Same as email: a new, unconfirmed account gets the confirm code ("resend", type sms), which works with public
  // sign-up off; a number that already has an account gets a sign-in code. Either is typed on the same screen.
  const isNew = !created.error;
  let { error } = isNew ? await supabase.auth.resend({ type: "sms", phone }) : await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false, channel: "sms" } });
  if (!isNew && error?.code === "signup_disabled") ({ error } = await supabase.auth.resend({ type: "sms", phone }));
  if (error) {
    logErrorCode("phone sign-up code failed", error.code ?? error.status);
    if (isRateLimit(error)) return slowDown();
  }
  return NextResponse.json({ ok: true }, { headers: noStore });
}

type AuthError = { code?: string; status?: number };
const isRateLimit = (e: AuthError) => e.status === 429 || Boolean(e.code?.includes("rate_limit"));
/** An address that already has an account: carry on and send the link, so the answer is the same either way. */
const isExisting = (e: AuthError) => e.code === "email_exists" || e.code === "user_already_exists" || e.status === 422;
const slowDown = () => NextResponse.json({ error: "slow down" }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });
