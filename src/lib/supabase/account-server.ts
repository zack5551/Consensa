import "server-only";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { formatPhone, phoneContact } from "@/lib/phone";
import { adminSupabase } from "./admin";
import { serverSupabase } from "./server";

export const noStore = { "Cache-Control": "no-store" };

/** Same as `public.email_hash()` in the database: SHA-256 of the trimmed, lower-cased address, in hex. */
export function emailHash(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

/**
 * The key an account's consent records are filed under, the same as `public.contact_hash()` in the database: the
 * email's hash, or for an account with only a phone, the hash of "tel:+" and its digits.
 */
export function contactHash(user: { email: string | null; phone: string | null }): string {
  return emailHash(user.email || phoneContact(user.phone ?? ""));
}

/** A form on another site can't act for a signed-in visitor. */
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return origin === null || origin === request.nextUrl.origin;
}

/**
 * The signed-in person, their session client and the secret-key client, or the response to send instead.
 * Account routes only ever act on the user the session names.
 */
export async function signedIn() {
  const supabase = await serverSupabase();
  const admin = adminSupabase();
  if (!supabase || !admin) return { ok: false, error: NextResponse.json({ error: "accounts off" }, { status: 404, headers: noStore }) } as const;
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  // An account has an email, or (with phone sign-in) only a phone. Neither means it isn't a real sign-in.
  const email = u?.email || null;
  const phone = u?.phone || null;
  if (!u || (!email && !phone)) return { ok: false, error: NextResponse.json({ error: "sign in" }, { status: 401, headers: noStore }) } as const;
  return {
    ok: true,
    user: {
      id: u.id,
      email,
      phone,
      /** What to show as "Signed in as": the email, else the phone written the Canadian way. */
      contact: email ?? formatPhone(`+${phone}`),
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      confirmed: Boolean(email ? u.email_confirmed_at : u.phone_confirmed_at),
    },
    supabase,
    admin,
  } as const;
}
