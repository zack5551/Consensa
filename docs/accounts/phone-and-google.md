# Sign-in by text and with Google (built, switched off)

zack, 2026-12-23: set everything up now, while there are no visitors. Both ways are in the code and **off** until
their checks pass and zack turns each one on. Email stays the default and always works. Sign-in is a no-go zone:
change it only with zack's OK.

| Switch (Vercel, type Config) | What it turns on |
| --- | --- |
| `NEXT_PUBLIC_SIGNIN_PHONE=1` | The Phone / Email tabs (phone first), phone sign-up in onboarding, `/api/auth/phone`, phone codes on `/api/auth/verify-code` |
| `NEXT_PUBLIC_SIGNIN_GOOGLE=1` | "Continue with Google" on the sign-in page |

A switch is read when the site is built: change it, then redeploy.

## 1. Phone: a 6-digit code by text, sent from Montréal

How it works:

1. The form (or onboarding) posts the number to our server, which reads it as a Canadian number
   (`src/lib/phone.ts`: area-code list, no N11 exchanges), runs the bot check and per-number limits, then asks
   Supabase for a code (`signInWithOtp`, `shouldCreateUser: false`; sign-up makes the account first, see below).
2. Supabase makes the code and calls our **Send SMS hook**, `POST /api/auth/sms-hook`, signed with Standard
   Webhooks (`src/lib/server/webhook-signature.ts`).
3. The hook checks the signature, checks again that the number is Canadian, caps texts per number (3 a quarter hour,
   6 a day), and sends the text through **AWS End User Messaging in ca-central-1** (`src/lib/server/aws-sms.ts`,
   signed with SigV4 by hand, no AWS SDK). The number and code never pass through a US texting company (rule 7).
4. The person types the code; `/api/auth/verify-code` checks it (`verifyOtp`, type `sms`).

The text is in the dictionaries (`signIn.phone.sms`), plain GSM-7 so it's one text (a unit test checks), and ends
with `@<site> #<code>` so phones offer the code for this site only.

Accounts with only a phone: the database files their consents under `contact_hash()` (the email's hash, or the hash
of `tel:+<digits>`), see `supabase/migrations/20261223000000_phone_sign_in.sql`. Marketing email consent is always
off for them (CASL is about email). Social-voting sponsor counts still match by email only, so phone-only accounts
are never counted there until LEX looks at it.

### What zack does (one step at a time; the coordinator walks through them)

AWS (account on the Paid plan: texting isn't on the Free plan):

1. Two-step sign-in on the root login; region **Canada (Central) ca-central-1** for everything.
2. AWS Budgets alert, and an account spend limit.
3. AWS End User Messaging → SMS: verify zack's own cell in the sandbox (US$1/month cap, 10 verified numbers).
4. Protect configuration: block every country except Canada. Copy its ID.
5. Buy a Canadian long code (no registration needed for Canada). Copy the number.
6. Set the SMS **enforced spend limit** (for example US$10/month).
7. IAM user `cansensus-sms` with only this policy, then an access key for it:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": "sms-voice:SendTextMessage",
         "Resource": "*",
         "Condition": { "StringEquals": { "aws:RequestedRegion": "ca-central-1" } }
       }
     ]
   }
   ```

8. Ask AWS for SMS production access (Support → Service limit increase → AWS End User Messaging SMS → ca-central-1 →
   SMS Production Access). Until then, only verified numbers get texts.

Vercel (Production; Secret for keys, Config for the rest):

| Name | Value |
| --- | --- |
| `AWS_SMS_ACCESS_KEY_ID` (Secret) | the IAM user's access key ID |
| `AWS_SMS_SECRET_ACCESS_KEY` (Secret) | its secret |
| `AWS_SMS_ORIGINATION` (Config) | the long code, `+1…` |
| `AWS_SMS_PROTECT_CONFIGURATION_ID` (Config) | the protect configuration ID |
| `SEND_SMS_HOOK_SECRET` (Secret) | the secret Supabase shows for the hook (`v1,whsec_…`) |

Supabase (Authentication):

1. Database: run the migration `20261223000000_phone_sign_in.sql` in the SQL Editor (after AEGIS signs it off).
2. Hooks → **Send SMS hook** → HTTPS → `https://<site>/api/auth/sms-hook`. Generate the secret there and put it in
   Vercel (above). Never paste it in chat.
3. Sign In / Providers → **Phone** on. The SMS provider fields don't matter once the hook is on. "SMS OTP
   Expiry" 300 seconds, "SMS OTP Length" 6.
4. Keep **Allow new users to sign up OFF**. Accounts are only made by our server, after the 18+ and terms step.
   Turn the Phone provider on in Supabase only when `NEXT_PUBLIC_SIGNIN_PHONE=1` goes on: once it is on, anyone with
   the public key can call Supabase directly, whatever our switch says. The hook refuses `phone_change` codes (we offer
   no "change my number"), so nobody can attach a number they don't hold to an account (AEGIS, 2026-12-23).
5. Rate Limits → SMS: keep it low (for example 30 an hour) until launch.

Then redeploy with `NEXT_PUBLIC_SIGNIN_PHONE=1`, sign up with zack's verified cell, and check that a call saves.

**Before the public uses it:** LEX adds AWS texting to the privacy policy and the PIA (Canadian region, numbers
kept only in Supabase Auth). Cost is about 1.3 US cents a text plus the long code's monthly fee.

## 2. Continue with Google

Google signs in a person who **already has a CANsensus account with the same Gmail address**: Supabase links the
Google login to it. Google's own consent screen isn't our 18+ and terms step, and public sign-up is off, so a Google
address with no account comes back to the sign-in page with "Create one first" (`link=google-no-account`).
Signing up with Google directly would need a "pending" account state (a later migration and LEX review).

What zack does:

1. Google Cloud console → new project "CANsensus" → OAuth consent screen: External, app name CANsensus, support
   email, links to the privacy policy and terms, scopes `openid`, `email`, `profile` only.
2. Credentials → OAuth client ID → Web application. Authorized redirect URI: the callback Supabase shows on its
   Google provider page (`https://<project>.supabase.co/auth/v1/callback`).
3. Supabase → Providers → Google: on, paste the client ID and secret there (never in chat).
4. Supabase → URL Configuration: the redirect list already has `https://<site>/api/auth/callback**`, which covers
   the `&via=google` the button adds.
5. Vercel: `NEXT_PUBLIC_SIGNIN_GOOGLE=1`, redeploy.

**Before the public uses it:** LEX and the PIA. Google is a US company; the sign-in passes through Google's servers,
which is a flow out of Canada that needs LEX's check and zack's sign-off (rule 7).
