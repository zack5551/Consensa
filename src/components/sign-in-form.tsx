"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { mailAppFor, suggestEmail } from "@/lib/email-typo";
import { emailSchema } from "@/lib/onboarding";
import { browserSupabase } from "@/lib/supabase/browser";
import { accountsEnabled } from "@/lib/supabase/env";
import { authErrorCode } from "@/lib/supabase/error-code";
import { CodeEntry } from "@/components/code-entry";
import { LinkedText } from "@/components/linked-text";
import { landingPath, welcomeHref } from "@/lib/return-path";
import { fill } from "@/lib/text";

/**
 * Passwordless sign-in: one email field, one action. The email carries a code and a link; either signs the person in
 * (the code on the device they're already on, see `CodeEntry`). The "sent" message is the same whether or not
 * the address has an account, so the form can't be used to find out who's signed up. Sign-in never creates an
 * account: new people go through onboarding (18+ check and consents) first. In the preview nothing is sent,
 * and the screen says so. `next` (already checked on the page) is where the link lands; without it, today.
 */
export function SignInForm({
  locale,
  t,
  legal,
  expired = false,
  otherDevice = false,
  next = null,
}: {
  locale: Locale;
  t: Dictionary["signIn"];
  legal: Pick<Dictionary["legal"], "signInNote" | "termsLink" | "disclaimerLink">;
  expired?: boolean;
  /** The email link was opened in another browser (often a phone's mail app): the code still works. */
  otherDevice?: boolean;
  next?: string | null;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ids = useId();

  useEffect(() => {
    if (sent) heading.current?.focus();
  }, [sent]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (!emailSchema.safeParse(value).success) {
      setError(true);
      return;
    }
    const supabase = await browserSupabase();
    if (supabase) {
      setBusy(true);
      setFailed(null);
      const { error: err } = await supabase.auth.signInWithOtp({
        email: value,
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${landingPath(locale, next)}` },
      });
      setBusy(false);
      // An unknown address is answered like a known one, so nobody can test who has an account. Only a real
      // failure (rate limit, network) shows an error.
      if (err && err.status !== 400 && err.status !== 422) {
        setFailed(authErrorCode(err));
        return;
      }
    }
    setSent(value);
  }

  const app = sent ? mailAppFor(sent) : null;
  const suggestion = emailSchema.safeParse(email.trim()).success ? suggestEmail(email) : null;

  if (sent) {
    return (
      <section className="grid gap-4">
        <h2 ref={heading} tabIndex={-1} className="m-0 font-display text-headline font-bold tracking-tight text-balance outline-none">
          {t.sentTitle}
        </h2>
        <p className="m-0 text-body-lg text-ink-2">{fill(t.sentBody, { email: sent })}</p>
        {accountsEnabled && <CodeEntry t={t.code} email={sent} landing={landingPath(locale, next)} />}
        {accountsEnabled && app && (
          <a href={app.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-self-start rounded-control border border-line px-4 py-2 text-body-sm font-semibold hover:bg-sunken">
            {fill(t.openMail, { app: app.name })}
          </a>
        )}
        {accountsEnabled && (
          // Unknown addresses get the same answer as real ones, so this is the nudge for someone new who came here first.
          <p className="m-0 text-body-sm text-ink-2">
            {t.noAccount}{" "}
            <Link href={welcomeHref(locale, next)} className="font-semibold text-link underline underline-offset-2">
              {t.getStarted}
            </Link>
          </p>
        )}
        {!accountsEnabled && (
          <p role="note" className="m-0 rounded-control border border-line bg-sunken p-3 text-body-sm">
            {t.previewNote}
          </p>
        )}
        <button type="button" onClick={() => setSent(null)} className="justify-self-start rounded-control border border-line px-4 py-2 text-body-sm font-semibold hover:bg-sunken">
          {t.another}
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      {(expired || otherDevice || failed) && (
        <p role="alert" className="m-0 rounded-control border border-line bg-sunken p-3 text-body-sm">
          {failed ? `${t.failed} ${fill(t.errorCode, { code: failed })}` : otherDevice ? t.otherDevice : t.expired}
        </p>
      )}
      <div className="grid gap-2">
        <label htmlFor={`${ids}-email`} className="text-body font-semibold">
          {t.email}
        </label>
        <input
          id={`${ids}-email`}
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(false);
          }}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${ids}-err` : undefined}
          className="h-12 w-full rounded-control border border-control bg-surface px-3 text-body text-ink aria-[invalid]:border-[var(--cn-danger)]"
        />
        {error && (
          <p id={`${ids}-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
            {t.invalid}
          </p>
        )}
        {suggestion && (
          <button type="button" onClick={() => setEmail(suggestion)} className="justify-self-start text-left text-body-sm font-semibold text-link underline underline-offset-2">
            {fill(t.didYouMean, { email: suggestion })}
          </button>
        )}
      </div>
      <button type="submit" disabled={busy} aria-busy={busy || undefined} className="min-h-11 disabled:opacity-60 rounded-control bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
        {t.submit}
      </button>
      {/* LEX's sign-in line (2026-12-19), also in the sign-in email. */}
      <p className="m-0 text-caption text-ink-2">
        <LinkedText
          text={legal.signInNote}
          links={{ terms: { href: `/${locale}/terms`, label: legal.termsLink }, disclaimer: { href: `/${locale}/disclaimer`, label: legal.disclaimerLink } }}
          className="font-semibold text-link underline underline-offset-2"
        />
      </p>
      <p className="m-0 text-body-sm text-ink-2">
        {t.newHere}{" "}
        <Link href={welcomeHref(locale, next)} className="font-semibold text-link underline underline-offset-2">
          {t.getStarted}
        </Link>
      </p>
    </form>
  );
}
