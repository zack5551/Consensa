import { NextResponse, type NextRequest } from "next/server";
import { landingAfterSignIn } from "@/lib/server/after-sign-in";
import { returnPath, safeNext } from "@/lib/supabase/config";
import { serverSupabase } from "@/lib/supabase/server";

/**
 * The email link lands here: swap the one-time code for a session cookie, then go to a page inside the app (or to the
 * Terms first when they changed, see `landingAfterSignIn`). The 6-digit code in the same email goes through
 * /api/auth/verify-code instead.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const supabase = await serverSupabase();
  if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(await landingAfterSignIn(supabase, next), origin));
  }
  const locale = next.split("/")[1] ?? "en";
  // An expired link keeps the page to come back to, so asking for a new one still lands there.
  const back = returnPath(next);
  return NextResponse.redirect(new URL(`/${locale}/sign-in?link=expired${back ? `&next=${back}` : ""}`, origin));
}
