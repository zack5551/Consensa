// Refreshes the throwaway-email list used at sign-up (src/lib/server/data/disposable-domains.json).
// Source: github.com/disposable-email-domains/disposable-email-domains (CC0 public domain, community kept).
// Run by hand, read the diff, and open a PR: `node scripts/update-disposable-domains.mjs <commit>`.
// The list is checked on our own server; no address is ever sent to the list's authors or anyone else.
import { writeFileSync } from "node:fs";

const commit = process.argv[2];
if (!commit || !/^[0-9a-f]{40}$/.test(commit)) {
  console.error("Give the full 40-character commit to pin, from the repository's history.");
  process.exit(1);
}
const url = `https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/${commit}/disposable_email_blocklist.conf`;
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: ${res.status}`);
const text = await res.text();
const domains = [...new Set(text.split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#")))].sort();
// Never block the everyday Canadian and global providers, whatever an upstream change says.
const neverBlock = new Set(["gmail.com", "outlook.com", "hotmail.com", "hotmail.ca", "live.ca", "live.com", "yahoo.com", "yahoo.ca", "icloud.com", "me.com", "videotron.ca", "sympatico.ca", "bell.net", "shaw.ca", "telus.net", "rogers.com", "cogeco.ca", "eastlink.ca", "proton.me", "protonmail.com"]);
const kept = domains.filter((d) => !neverBlock.has(d));
if (kept.length < 1000) throw new Error(`Only ${kept.length} domains: refusing to write a list that small.`);
writeFileSync(
  new URL("../src/lib/server/data/disposable-domains.json", import.meta.url),
  JSON.stringify({ source: "https://github.com/disposable-email-domains/disposable-email-domains", licence: "CC0-1.0", commit, domains: kept }) + "\n",
);
console.log(`Wrote ${kept.length} domains from ${commit}.`);
