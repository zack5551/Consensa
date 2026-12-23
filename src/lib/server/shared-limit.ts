import "server-only";
import { createHash } from "node:crypto";
import { rateLimiter } from "@/lib/rate-limit";
import { logErrorCode } from "@/lib/server/error-code-log";
import { adminSupabase } from "@/lib/supabase/admin";

export type SharedLimiter = (key: string) => Promise<boolean>;

/**
 * A rate limit every server shares and a restart doesn't reset (AEGIS, 2026-12-23): one counter per limit, key and
 * time window in Supabase (`public.rate_limit_hit`, migration 20261223120000). This server's own in-memory limit,
 * with the same numbers, runs first, so a burst never reaches the database and the limit still holds if the database
 * can't be reached or the migration hasn't been run yet. The key is hashed with the limit's name before it leaves
 * this server: the database never sees a number, an address or a user id.
 */
export function sharedLimiter({ bucket, limit, windowMs }: { bucket: string; limit: number; windowMs: number }): SharedLimiter {
  if (!/^[a-z0-9:_-]{1,40}$/.test(bucket)) throw new Error(`bad limit name: ${bucket}`);
  const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
  const local = rateLimiter({ limit, windowMs });
  let warned = false;
  return async (key) => {
    if (!local(key)) return false;
    const admin = adminSupabase();
    if (!admin) return true;
    try {
      const keyHash = createHash("sha256").update(`${bucket}\n${key}`).digest("hex");
      const { data, error } = await admin.rpc("rate_limit_hit", { p_bucket: bucket, p_key: keyHash, p_limit: limit, p_window_seconds: windowSeconds });
      if (!error && typeof data === "boolean") return data;
      if (!warned) {
        warned = true;
        logErrorCode(`shared limit ${bucket} unavailable`, error?.code ?? "no answer");
      }
    } catch {
      if (!warned) {
        warned = true;
        logErrorCode(`shared limit ${bucket} unavailable`, "threw");
      }
    }
    return true;
  };
}

/** True only when every limit allows the key, checked in order: a refusal stops the later ones counting the hit. */
export async function allowAll(checks: ReadonlyArray<readonly [SharedLimiter, string]>): Promise<boolean> {
  for (const [allow, key] of checks) if (!(await allow(key))) return false;
  return true;
}
