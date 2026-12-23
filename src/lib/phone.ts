/**
 * Canadian cell numbers for sign-in by text. Framework-free, so the browser form and the server routes read a number
 * the same way. Only Canadian numbers are accepted: the text goes out from Montréal to Canadian carriers, and the
 * sending account blocks every other country too (AWS protect configuration), so this is the first of two fences.
 */

/**
 * Canada's geographic area codes (CNAC list, checked 2026-12-23). A new overlay code has to be added here before
 * numbers in it can sign in by text; until then those people can still use email.
 */
export const CANADIAN_AREA_CODES: ReadonlySet<string> = new Set([
  "204", "226", "236", "249", "250", "257", "263", "289", "306", "343", "354", "365", "367", "368", "382", "387",
  "403", "416", "418", "428", "431", "437", "438", "450", "460", "468", "474", "506", "514", "519", "548", "579",
  "581", "584", "587", "604", "613", "639", "647", "672", "683", "705", "709", "742", "753", "778", "780", "782",
  "807", "819", "825", "867", "873", "879", "902", "905", "942",
]);

/**
 * A typed or pasted number as E.164 ("+15145551234"), or null when it isn't a Canadian number. Spaces, dashes, dots,
 * brackets and a leading "+1" or "1" are all fine. The exchange (the next three digits) can't start with 0 or 1 or be
 * an N11 service code like 911, so obvious junk never costs a text.
 */
export function canadianPhone(value: string): string | null {
  if (value.length > 40) return null;
  let digits = value.replace(/[\s().\-]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  digits = digits.replace(/^\+/, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  const area = digits.slice(0, 3);
  const exchange = digits.slice(3, 6);
  if (!CANADIAN_AREA_CODES.has(area)) return null;
  if (/^[01]/.test(exchange) || /^\d11$/.test(exchange)) return null;
  return `+1${digits}`;
}

/** "+15145551234" → "514 555-1234", the way Canadians write it. Anything else comes back as it was. */
export function formatPhone(e164: string): string {
  const m = /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `${m[1]} ${m[2]}-${m[3]}` : e164;
}

/**
 * The text that stands in for an email address in the consent records of an account that has only a phone, the same
 * as `public.contact_hash()` in the database: "tel:+" and the digits. Supabase stores phones without the "+".
 */
export function phoneContact(phone: string): string {
  return `tel:+${phone.replace(/\D/g, "")}`;
}
