import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { termsCurrent, type ConsentRow } from "@/lib/account";
import { TERMS_VERSION } from "@/lib/supabase/config";

/**
 * Where a person goes right after signing in, by link or by code: `next` (already checked), unless the Terms changed
 * since they last accepted them, in which case they see the Terms first and are asked again (Terms s. 18). On a read
 * error it carries on to `next`: the Terms page and account screen check again.
 */
export async function landingAfterSignIn(supabase: Pick<SupabaseClient, "from">, next: string): Promise<string> {
  const { data } = await supabase.from("consent_log").select("kind, version, given_at, withdrawn_at").eq("kind", "terms");
  if (data && !termsCurrent(data as ConsentRow[], TERMS_VERSION)) return `/${next.split("/")[1] ?? "en"}/terms#accept`;
  return next;
}
