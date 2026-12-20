/**
 * "Did you mean name@gmail.com?": a typo check for the email box, in the spirit of Mailcheck (MIT), written here
 * with no package and nothing sent anywhere. It only suggests; the person decides. The domain list leans Canadian
 * (the big webmail services plus Canadian internet providers).
 */
const DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "hotmail.ca",
  "outlook.com",
  "live.com",
  "live.ca",
  "msn.com",
  "yahoo.com",
  "yahoo.ca",
  "icloud.com",
  "me.com",
  "proton.me",
  "protonmail.com",
  "videotron.ca",
  "sympatico.ca",
  "bell.net",
  "rogers.com",
  "shaw.ca",
  "telus.net",
  "cogeco.ca",
  "eastlink.ca",
] as const;

const TLDS = ["com", "ca", "net", "org", "me"] as const;

/** Edit distance between two short strings (letters added, removed, swapped in place). */
export function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] ?? 0;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j] ?? 0;
      row[j] = Math.min((row[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length] ?? 0;
}

/** The corrected address when the domain looks like a typo of a common one, else null. */
export function suggestEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  const user = email.slice(0, at);
  const domain = email.slice(at + 1);
  if ((DOMAINS as readonly string[]).includes(domain)) return null;

  // The ending alone first: "example.con" → "example.com".
  const dot = domain.lastIndexOf(".");
  const tld = dot > 0 ? domain.slice(dot + 1) : "";
  const tldFix = dot > 0 && !(TLDS as readonly string[]).includes(tld) && tld.length >= 2 ? TLDS.find((t) => distance(tld, t) === 1) : undefined;
  const fixedEnding = tldFix ? `${domain.slice(0, dot)}.${tldFix}` : domain;

  // Then a close match to a known domain: "gmial.com", "hotmial.ca", "gmial.con".
  let best: string | null = null;
  let bestScore = Infinity;
  for (const known of DOMAINS) {
    const d = distance(fixedEnding, known);
    if (d < bestScore) {
      best = known;
      bestScore = d;
    }
  }
  // Short domains get one edit at most, so a real "love.com" is only rarely taken for "live.com".
  if (best && best !== domain && bestScore <= (best.length >= 9 ? 2 : 1)) return `${user}@${best}`;
  return tldFix ? `${user}@${fixedEnding}` : null;
}

export type MailApp = { name: "Gmail" | "Outlook" | "Yahoo"; href: string };

/** A button to open the person's webmail, when their address makes it obvious which one (no guessing otherwise). */
export function mailAppFor(value: string): MailApp | null {
  const domain = value.trim().toLowerCase().split("@")[1] ?? "";
  if (domain === "gmail.com") return { name: "Gmail", href: "https://mail.google.com/mail/u/0/#search/CANsensus" };
  if (["hotmail.com", "hotmail.ca", "outlook.com", "live.com", "live.ca", "msn.com"].includes(domain)) return { name: "Outlook", href: "https://outlook.live.com/mail/0/" };
  if (["yahoo.com", "yahoo.ca"].includes(domain)) return { name: "Yahoo", href: "https://mail.yahoo.com/" };
  return null;
}
