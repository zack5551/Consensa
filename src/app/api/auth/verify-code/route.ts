import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { allowAll, sharedLimiter } from "@/lib/server/shared-limit";
import { landingAfterSignIn } from "@/lib/server/after-sign-in";
import { logErrorCode } from "@/lib/server/error-code-log";
import { callerIp } from "@/lib/server/proxy-check";
import { canadianPhone } from "@/lib/phone";
import { phoneSignInEnabled } from "@/lib/sign-in-options";
import { emailHash, noStore, sameOrigin } from "@/lib/supabase/account-server";
import { MAX_NEXT_LENGTH, safeNext } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

/** Supabase's email code is 6 digits by default (the project can set 6 to 10). Spaces and dashes typed or pasted are dropped. */
const CODE_PATTERN = /^\d{6,10}$/;

const codeSchema = z
  .object({
    email: z.string().trim().email().max(254).optional(),
    phone: z.string().max(40).optional(),
    code: z
      .string()
      .max(20)
      .transform((c) => c.replace(/[\s-]/g, ""))
      .pipe(z.string().regex(CODE_PATTERN)),
    next: z.string().max(MAX_NEXT_LENGTH).optional(),
  })
  .strict();

/** Exactly one of an email (the code from the sign-in email) or a Canadian phone (the code by text, when phone is on). */
type Contact = { email: string } | { phone: string };
function contactOf(body: z.infer<typeof codeSchema>): Contact | null {
  if (body.email && !body.phone) return { email: body.email };
  if (body.phone && !body.email && phoneSignInEnabled()) {
    const phone = canadianPhone(body.phone);
    return phone ? { phone } : null;
  }
  return null;
}

/**
 * Wrong guesses are capped twice over, in a database counter every server shares: per caller, and per address (by hash only,
 * never the address itself), so a code can't be guessed by spreading tries. Supabase Auth also limits verify calls,
 * and a code expires after 15 minutes either way.
 */
const allowCaller = sharedLimiter({ bucket: "verify-code:caller", limit: 10, windowMs: 60_000 });
const allowAddress = sharedLimiter({ bucket: "verify-code:contact", limit: 5, windowMs: 15 * 60_000 });

/**
 * The 6-digit code from the sign-in email, or from the text when phone sign-in is on. It signs the person in on the device they're already using, which the
 * link can't promise on a phone (mail apps often open links in their own browser). A wrong, expired or used code all
 * get the same answer, and so does an address with no account, so nobody can use this to find out who signed up.
 * On success the session cookie is set on this response and the page goes where the link would have gone.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: noStore });
  const parsed = codeSchema.safeParse(await request.json().catch(() => null));
  const contact = parsed.success ? contactOf(parsed.data) : null;
  if (!parsed.success || !contact) return NextResponse.json({ error: "invalid code" }, { status: 400, headers: noStore });
  const { code } = parsed.data;
  const caller = callerIp(request.headers, Boolean(process.env.VERCEL)) ?? "unknown";
  const key = emailHash("email" in contact ? contact.email : `tel:${contact.phone}`);
  if (!(await allowAll([[allowCaller, caller], [allowAddress, key]]))) return NextResponse.json({ error: "slow down" }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });

  const supabase = await serverSupabase();
  if (!supabase) return NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore });

  const { error } = await supabase.auth.verifyOtp("email" in contact ? { email: contact.email, token: code, type: "email" } : { phone: contact.phone, token: code, type: "sms" });
  if (error) {
    // Only the code is logged, never the address or number.
    logErrorCode("sign-in code failed", error.code ?? error.status);
    if (error.status === 429 || error.code?.includes("rate_limit")) return NextResponse.json({ error: "slow down" }, { status: 429, headers: { ...noStore, "Retry-After": "60" } });
    return NextResponse.json({ error: "invalid code" }, { status: 400, headers: noStore });
  }
  const next = safeNext(parsed.data.next);
  return NextResponse.json({ ok: true, to: await landingAfterSignIn(supabase, next) }, { headers: noStore });
}
