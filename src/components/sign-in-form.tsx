"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { setBotWidgetStrings, solveBotCheck, type BotWidgetStrings } from "@/lib/bot-check-client";
import { emailSchema } from "@/lib/onboarding";
import { canadianPhone, formatPhone } from "@/lib/phone";
import { googleSignInOn, phoneSignInOn } from "@/lib/sign-in-options";
import { browserSupabase } from "@/lib/supabase/browser";
import { accountsEnabled } from "@/lib/supabase/env";
import { authErrorCode } from "@/lib/supabase/error-code";
import { CodeEntry } from "@/components/code-entry";
import { EmailSuggestion } from "@/components/email-suggestion";
import { LinkedText } from "@/components/linked-text";
import { landingPath, welcomeHref } from "@/lib/return-path";
import { fill } from "@/lib/text";

type Method = "phone" | "email";
type Sent = { method: "email"; email: string } | { method: "phone"; phone: string };
export type SignInNotice = "expired" | "other-device" | "google-no-account" | "google-failed" | null;

/**
 * Passwordless sign-in. Email is always on: the email carries a code and a link, and either signs the person in (the
 * code on the device they're already on, see `CodeEntry`). Two more ways are built but switched off until zack turns
 * them on (`sign-in-options.ts`): a code by text to a Canadian cell, shown first when it's on, and "Continue with
 * Google". The "sent" message is the same whether or not the address or number has an account, so the form can't be
 * used to find out who's signed up. Sign-in never creates an account: new people go through onboarding (18+ check and
 * consents) first. In the preview nothing is sent, and the screen says so. `next` (already checked on the page) is
 * where the person lands; without it, today.
 */
export function SignInForm({
  locale,
  t,
  legal,
  bot,
  notice = null,
  next = null,
}: {
  locale: Locale;
  t: Dictionary["signIn"];
  legal: Pick<Dictionary["legal"], "signInNote" | "termsLink" | "disclaimerLink">;
  /** The bot check's own labels (it shows none while solving). */
  bot: BotWidgetStrings;
  /** Why the person is back here: a used link, a link opened in another browser, or a Google sign-in that didn't go through. */
  notice?: SignInNotice;
  next?: string | null;
}) {
  const [method, setMethod] = useState<Method>(phoneSignInOn ? "phone" : "email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [left, setLeft] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const ids = useId();
  const landing = landingPath(locale, next);

  useEffect(() => {
    if (sent) heading.current?.focus();
  }, [sent]);

  async function sendEmail(value: string) {
    const supabase = await browserSupabase();
    if (supabase) {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: value,
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/api/auth/callback?next=${landing}` },
      });
      // An unknown address is answered like a known one, so nobody can test who has an account. Only a real
      // failure (rate limit, network) shows an error.
      if (err && err.status !== 400 && err.status !== 422) return authErrorCode(err);
    }
    return null;
  }

  /** Through our server, not straight to Supabase, so the bot check and per-number limits run before a text is paid for. */
  async function sendText(value: string): Promise<string | null> {
    if (!accountsEnabled) return null;
    setBotWidgetStrings(locale, bot);
    try {
      const altcha = await solveBotCheck();
      const res = await fetch("/api/auth/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: value, altcha }) });
      if (res.ok) return null;
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return (body?.error ?? `http_${res.status}`).replace(/\s/g, "_");
    } catch {
      return "network";
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const value = method === "email" ? (emailSchema.safeParse(email.trim()).success ? email.trim() : null) : canadianPhone(phone);
    if (!value) {
      setError(true);
      return;
    }
    setBusy(true);
    setFailed(null);
    const problem = method === "email" ? await sendEmail(value) : await sendText(value);
    setBusy(false);
    if (problem) return setFailed(problem);
    setSent(method === "email" ? { method, email: value } : { method, phone: value });
  }

  async function google() {
    const supabase = await browserSupabase();
    if (!supabase) return setFailed("accounts_off");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      // Always ask which Google account, so a shared computer doesn't pick someone else's.
      options: { redirectTo: `${window.location.origin}/api/auth/callback?next=${landing}&via=google`, queryParams: { prompt: "select_account" } },
    });
    // On success the browser is already leaving for Google.
    if (err) {
      setBusy(false);
      setFailed(authErrorCode(err));
    }
  }

  if (sent) {
    const byText = sent.method === "phone";
    const codeT = byText ? { ...t.code, label: t.phone.codeLabel, hint: t.phone.codeHint, short: t.phone.codeShort, wrong: t.phone.codeWrong } : t.code;
    return (
      <section className="grid gap-4">
        <h2 ref={heading} tabIndex={-1} className="m-0 font-display text-headline font-extrabold tracking-tight text-balance outline-none">
          {byText ? t.phone.sentTitle : t.sentTitle}
        </h2>
        <p className="m-0 text-body-lg text-ink-2">{byText ? fill(t.phone.sentBody, { phone: formatPhone(sent.phone) }) : fill(t.sentBody, { email: sent.email })}</p>
        {accountsEnabled && (sent.method === "phone" ? <CodeEntry t={codeT} phone={sent.phone} landing={landing} /> : <CodeEntry t={codeT} email={sent.email} landing={landing} />)}
        {accountsEnabled && (
          // Unknown addresses and numbers get the same answer as real ones, so this is the nudge for someone new who came here first.
          <p className="m-0 text-body-sm text-ink-2">
            {byText ? t.phone.noAccount : t.noAccount}{" "}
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
        <button type="button" onClick={() => setSent(null)} className="min-h-11 justify-self-start rounded-control border border-line px-4 py-2 text-body-sm font-semibold hover:bg-sunken">
          {byText ? t.phone.another : t.another}
        </button>
      </section>
    );
  }

  const noticeText =
    notice === "other-device" ? t.otherDevice : notice === "expired" ? t.expired : notice === "google-no-account" ? t.google.noAccount : notice === "google-failed" ? t.google.failed : null;
  const failedText = failed ? `${method === "phone" ? t.phone.failed : t.failed} ${fill(t.errorCode, { code: failed })}` : null;
  const inputClass = "h-12 w-full rounded-control border border-control bg-surface px-3 text-body text-ink aria-[invalid]:border-[var(--cn-danger)]";

  return (
    <div className="grid gap-5">
      {(noticeText || failedText) && (
        <p role="alert" className="m-0 rounded-control border border-line bg-sunken p-3 text-body-sm">
          {failedText ?? noticeText}
        </p>
      )}

      {googleSignInOn && accountsEnabled && (
        <>
          <button type="button" onClick={() => void google()} disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-3 rounded-full border border-line-strong bg-surface px-5 py-3 text-body font-semibold text-ink hover:bg-sunken disabled:opacity-60 press">
            {/* Google's own mark, as its sign-in branding rules ask; a static file so no colour lives in this component. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/google-g.svg" alt="" width={20} height={20} className="size-5" />
            {t.google.button}
          </button>
          <div className="flex items-center gap-3 text-caption text-ink-2" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            {t.google.or}
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={submit} noValidate className="grid gap-5">
        {phoneSignInOn && (
          <fieldset className="m-0 border-0 p-0">
            <legend className="sr-only">{t.phone.methods}</legend>
            <div className="grid grid-cols-2 gap-1 rounded-full bg-sunken p-1">
              {(["phone", "email"] as const).map((m) => (
                <label
                  key={m}
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-full px-3 text-body-sm font-semibold text-ink-2 has-[:checked]:bg-surface has-[:checked]:text-ink has-[:checked]:shadow-card has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--cn-focus)]"
                >
                  <input
                    type="radio"
                    name={`${ids}-method`}
                    value={m}
                    checked={method === m}
                    onChange={() => {
                      setMethod(m);
                      setError(false);
                      setFailed(null);
                    }}
                    className="sr-only"
                  />
                  {m === "phone" ? t.phone.phoneTab : t.phone.emailTab}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {method === "phone" ? (
          <div className="grid gap-2">
            <label htmlFor={`${ids}-phone`} className="text-body font-semibold">
              {t.phone.label}
            </label>
            <div className="flex items-stretch gap-2">
              {/* Canada only: the country code is fixed, shown, and not part of what's typed. */}
              <span className="inline-flex h-12 items-center rounded-control border border-line bg-sunken px-3 text-body font-semibold text-ink-2 tabular" aria-hidden="true">
                +1
              </span>
              <input
                id={`${ids}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                enterKeyHint="send"
                maxLength={20}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setError(false);
                }}
                aria-invalid={error || undefined}
                aria-describedby={`${ids}-phone-hint${error ? ` ${ids}-err` : ""}`}
                className={`${inputClass} tabular`}
              />
            </div>
            <p id={`${ids}-phone-hint`} className="m-0 text-caption text-ink-2">
              {t.phone.hint}
              <span className="block">{t.phone.rates}</span>
            </p>
            {error && (
              <p id={`${ids}-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
                {t.phone.invalid}
              </p>
            )}
          </div>
        ) : (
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
              onBlur={() => setLeft(true)}
              aria-invalid={error || undefined}
              aria-describedby={error ? `${ids}-err` : undefined}
              className={inputClass}
            />
            {error && (
              <p id={`${ids}-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
                {t.invalid}
              </p>
            )}
            <EmailSuggestion email={email} show={left} t={t} onUse={setEmail} />
          </div>
        )}
        <button type="submit" disabled={busy} aria-busy={busy || undefined} className="min-h-11 disabled:opacity-60 rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
          {method === "phone" ? t.phone.submit : t.submit}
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
    </div>
  );
}
