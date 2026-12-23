import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { canadianPhone } from "@/lib/phone";
import { verifyBotCheck } from "@/lib/server/bot-check";
import { logErrorCode } from "@/lib/server/error-code-log";
import { callerIp } from "@/lib/server/proxy-check";
import { allowAll, sharedLimiter } from "@/lib/server/shared-limit";
import { phoneSignInEnabled } from "@/lib/sign-in-options";
import { emailHash, noStore, sameOrigin } from "@/lib/supabase/account-server";
import { serverSupabase } from "@/lib/supabase/server";

const bodySchema = z.object({ phone: z.string().max(40), altcha: z.string().max(4096).nullable().optional() }).strict();

/** Each text costs money: 5 asks a quarter hour per caller, 3 per number (by hash, never the number), counted in the database. */
const allowCaller = sharedLimiter({ bucket: "phone-code:caller", limit: 5, windowMs: 15 * 60_000 });
const allowNumber = sharedLimiter({ bucket: "phone-code:number", limit: 3, windowMs: 15 * 60_000 });

/**
 * "Text me a code" for someone who already has an account. It goes through the server, not straight from the browser
 * to Supabase, so the bot check and the per-number limits run before a text is paid for. Sign-in never creates an
 * account (`shouldCreateUser: false`): new people sign up through onboarding (18+ and terms) first. A number with no
 * account gets the same answer as one with an account, so nobody can use this to find out who signed up.
 */
export async function POST(request: NextRequest) {
  if (!phoneSignInEnabled()) return NextResponse.json({ error: "phone off" }, { status: 404, headers: noStore });
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const phone = parsed.success ? canadianPhone(parsed.data.phone) : null;
  if (!parsed.success || !phone) return NextResponse.json({ error: "invalid phone" }, { status: 400, headers: noStore });
  const caller = callerIp(request.headers, Boolean(process.env.VERCEL)) ?? "unknown";
  if (!(await allowAll([[allowCaller, caller], [allowNumber, emailHash(`tel:${phone}`)]]))) return slowDown();

  const supabase = await serverSupabase();
  if (!supabase) return NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore });
  if ((await verifyBotCheck(parsed.data.altcha ?? null)) === "fail") return NextResponse.json({ error: "bot check" }, { status: 403, headers: noStore });

  const { error } = await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false, channel: "sms" } });
  if (error) {
    // Only the code is logged, never the number. An unknown number (400/422, signup_disabled) looks like success.
    logErrorCode("phone code failed", error.code ?? error.status);
    if (error.status === 429 || error.code?.includes("rate_limit")) return slowDown();
    if (error.status !== 400 && error.status !== 422) return NextResponse.json({ error: error.code ?? `http_${error.status ?? 500}` }, { status: 502, headers: noStore });
  }
  return NextResponse.json({ ok: true }, { headers: noStore });
}

const slowDown = () => NextResponse.json({ error: "slow down" }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });
