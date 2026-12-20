/** The web address of a big email provider's inbox, for an "Open Gmail" button after a sign-in code is sent. */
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
