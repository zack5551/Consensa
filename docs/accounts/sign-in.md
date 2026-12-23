# Sign-in: email code, Montréal email, passkeys, admin 2FA

Plan and reasons: zack's research doc (Dec 19, 2026). Sign-in is a no-go zone: change it only with zack's OK.

## 1. Email code + link (live in code)

Every sign-in or sign-up email carries a short code **and** the link. Either one signs the person in.

- The code is typed on the screen they're already on (`src/components/code-entry.tsx`), so it works when a phone's
  mail app opens the link in its own browser. Phones offer the code from the email (`autocomplete="one-time-code"`).
- `POST /api/auth/verify-code` checks it with Supabase (`verifyOtp`, type `email`), sets the session cookie, and
  answers with where to go: the page they came from, or the Terms first when they changed (`landingAfterSignIn`,
  shared with the link's `/api/auth/callback`).
- A wrong, expired or used code, and an address with no account, all get the same answer. Guesses are capped at
  10 a minute per caller and 5 per 15 minutes per address (by hash), on top of Supabase's own limits.
- No new data is stored. The code lives in Supabase Auth (Montréal) and expires with the link.

**One-time Supabase step (zack):** the email only shows a code once the templates use `{{ .Token }}`.
Authentication → Emails → Templates: paste `email-templates/magic-link.html` into **Magic Link** and
`email-templates/confirm-signup.html` into **Confirm signup**, with the subject line written at the top of each
file. Both pick English or French from the account's language. Safe to do before or after the code merges: the
link keeps working either way. Authentication → Providers → Email: "Email OTP Expiration" stays 900 seconds
(15 minutes, the time the copy promises) and "Email OTP Length" 6.

## 2. Sign-in email from Montréal (prepared, off)

Supabase's built-in sender only delivers to the project's own team and has a tiny hourly limit, so **public
sign-ups stay closed until this is done** (launch gate in `docs/security/README.md`). Needs the cansensus.ca domain.

1. AWS console, region **Canada (Central) ca-central-1** → Amazon SES → Identities → create a **domain** identity
   for cansensus.ca, add the DKIM records it shows at the domain's DNS, and a custom MAIL FROM (`mail.cansensus.ca`).
   Add SPF and a DMARC record (`p=quarantine` once mail flows).
2. SES → Account dashboard → request production access (leaves the sandbox).
3. SES → SMTP settings → create SMTP credentials. Keep them in AWS and paste them only into Supabase.
4. Supabase → Authentication → Emails → SMTP: host `email-smtp.ca-central-1.amazonaws.com`, port 587, sender
   `CANsensus <bonjour@cansensus.ca>` (or the address LEX picks), the SMTP user and password.
5. Raise Supabase's email rate limit (Authentication → Rate Limits) to fit launch traffic.

No code change: Supabase sends the same templates through SES. Cost is about US$0.10 per 1,000 emails.

## 2b. Sign-in by text and with Google (built, off)

See [phone-and-google.md](phone-and-google.md): a code by text through AWS in Montréal, and "Continue with Google"
for existing accounts. Both are behind switches that default to off.

## 3. Passkeys: Face ID, fingerprint, phone PIN (prepared, off)

Built into Supabase Auth (still marked experimental; our supabase-js is new enough). **Wait for cansensus.ca:** a
passkey is bound to the domain (its Relying Party ID). Passkeys made on the vercel.app address would all stop
working after the move.

When the domain is live: Authentication → Passkeys → on, RP ID `cansensus.ca`, origins `https://cansensus.ca`.
Then one PR: `experimental: { passkey: true }` on the browser client, a "Sign in with Face ID" button
(`signInWithPasskey`), an offer after the first sign-in (`registerPasskey`), and a "Your passkeys" list on the
account page (`passkey.list` / `delete`). Only a public key is stored, in Montréal. AEGIS tests it on a preview first.

## 4. Two-factor (2FA)

- **Players:** none required. Their accounts hold nothing of value, and passkeys (above) are stronger than a
  password plus a code.
- **Admins:** the site has no admin accounts. The question review page uses a signed link that lasts a week
  (`src/engine/notify/review-link.ts`). The real admin keys are the dashboards, so 2FA goes on each of them, with an
  authenticator app (not text messages): Supabase, Vercel, GitHub, AWS, and the email inbox the review links go to.
