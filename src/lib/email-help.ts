/**
 * Email help at sign-up, kept framework-free so it runs in the browser and in tests:
 * - `suggestEmail` offers "Did you mean name@gmail.com?" for a likely typo in the part after the @. Same idea as
 *   Mailcheck (MIT, github.com/mailcheck/mailcheck), written here so there's no outside package. It runs on the
 *   person's device and sends nothing anywhere. It only suggests: the person decides.
 * - `inboxFor` gives the web address of a big email provider's inbox, for an "Open Gmail" button after a code is sent.
 */

/** The providers people in Canada use most, Canadian internet providers included. */
export const COMMON_DOMAINS = [
  "gmail.com", "hotmail.com", "hotmail.ca", "outlook.com", "live.ca", "live.com", "msn.com", "yahoo.com", "yahoo.ca",
  "icloud.com", "me.com", "videotron.ca", "sympatico.ca", "bell.net", "shaw.ca", "telus.net", "rogers.com",
  "cogeco.ca", "eastlink.ca", "proton.me", "protonmail.com", "aol.com",
] as const;

/** Endings people mistype, and the ending they almost always meant. Real endings (.co, .cm, .om) are left alone. */
const TLD_FIXES: Record<string, string> = { con: "com", cmo: "com", comm: "com", ocm: "com", vom: "com", xom: "com", cpm: "com", caa: "ca", cs: "ca", nte: "net", ner: "net" };

/** Letters changed, added or removed, with a swap of two neighbours counted as one (optimal string alignment). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = d[i]!;
      const up = d[i - 1]!;
      row[j] = Math.min(up[j]! + 1, row[j - 1]! + 1, up[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/** A corrected address when the part after the @ looks like a typo of a common provider or ending, else null. */
export function suggestEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const name = email.slice(0, at);
  const domain = email.slice(at + 1);
  if ((COMMON_DOMAINS as readonly string[]).includes(domain)) return null;

  // Closest common provider, at most two slips away (one for short names). Very short ones (me.com, aol.com) are too
  // close to real company domains to guess at, so they're never suggested.
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const candidate of COMMON_DOMAINS) {
    if (candidate.length < 8) continue;
    const distance = editDistance(domain, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  const limit = domain.length <= 7 ? 1 : 2;
  if (best && bestDistance > 0 && bestDistance <= limit) return `${name}@${best}`;

  // Otherwise just the ending: name@company.con → name@company.com.
  const dot = domain.lastIndexOf(".");
  if (dot > 0) {
    const fixed = TLD_FIXES[domain.slice(dot + 1)];
    if (fixed) return `${name}@${domain.slice(0, dot)}.${fixed}`;
  }
  return null;
}

export type Inbox = { name: string; href: string };

const INBOXES: { name: string; href: string; domains: readonly string[] }[] = [
  { name: "Gmail", href: "https://mail.google.com/mail/u/0/#inbox", domains: ["gmail.com"] },
  { name: "Outlook", href: "https://outlook.live.com/mail/0/", domains: ["hotmail.com", "hotmail.ca", "outlook.com", "live.ca", "live.com", "msn.com"] },
  { name: "Yahoo Mail", href: "https://mail.yahoo.com/", domains: ["yahoo.com", "yahoo.ca"] },
  { name: "iCloud Mail", href: "https://www.icloud.com/mail", domains: ["icloud.com", "me.com"] },
  { name: "Proton Mail", href: "https://mail.proton.me/", domains: ["proton.me", "protonmail.com"] },
];

/** The inbox to open for this address, or null for any other provider (no guessing at work or school mail). */
export function inboxFor(email: string): Inbox | null {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  const match = INBOXES.find((i) => i.domains.includes(domain));
  return match ? { name: match.name, href: match.href } : null;
}
