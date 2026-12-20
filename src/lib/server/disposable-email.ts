import list from "@/lib/server/data/disposable-domains.json";

/**
 * Throwaway-email check at sign-up, on our own server. The list comes from the community-kept, public-domain
 * disposable-email-domains project, pinned to one commit (refresh with scripts/update-disposable-domains.mjs).
 * Nothing is sent outside: the address is only compared with the list in memory. It keeps quick fake accounts out
 * of "Canada says"; the bot check and the rate limit still do the heavy lifting.
 */
const blocked: ReadonlySet<string> = new Set(list.domains);

/** True when the address's domain, or any domain it sits under (mail.example.com → example.com), is on the list. */
export function isDisposableEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) if (blocked.has(parts.slice(i).join("."))) return true;
  return false;
}
