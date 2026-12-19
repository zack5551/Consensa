/**
 * Real numbers only (zack, 2026-12-19). The live site shows a crowd number only when real people made the calls
 * behind it. The hand-written questions keep their made-up crowds (forecaster counts, history, regions, "why it
 * moved" stories, sample polls) for local work and the test suites, where there is no database to hold real calls.
 *
 * On: whenever the site has its database (the live site and anything else with SUPABASE_SECRET_KEY), or when
 * CONSENSA_REAL_NUMBERS=1 forces it for a local check. Off: local dev and the test builds, which have neither.
 */
export function realNumbersOnly(): boolean {
  if (process.env.VITEST && process.env.CONSENSA_REAL_NUMBERS !== "1") return false;
  return process.env.CONSENSA_REAL_NUMBERS === "1" || Boolean(process.env.SUPABASE_SECRET_KEY);
}
