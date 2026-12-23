"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { LinkedText } from "@/components/linked-text";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { EmailSuggestion } from "@/components/email-suggestion";
import { Icon } from "@/components/shell/icons";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { setBotWidgetStrings, solveBotCheck } from "@/lib/bot-check-client";
import { CONSENT_VERSION, DISCLAIMER_VERSION, type SignupMetadata } from "@/lib/supabase/config";
import { accountsEnabled } from "@/lib/supabase/env";
import { canadianPhone, formatPhone } from "@/lib/phone";
import { phoneSignInOn } from "@/lib/sign-in-options";
import { emailSchema, isAdult, PROFILE_STORAGE_KEY, regionChoices, stepNumber, steps, todayInToronto, type RegionChoice, type Step } from "@/lib/onboarding";
import type { Category } from "@/lib/question";
import { landingPath } from "@/lib/return-path";
import { fill } from "@/lib/text";

// Only the last screen shows the code box, so it loads then, keeping the first load inside the performance budget.
const CodeEntry = dynamic(() => import("@/components/code-entry").then((m) => m.CodeEntry));

type Props = {
  locale: Locale;
  t: Dictionary["onboarding"];
  regionNames: Dictionary["province"]["names"];
  /** The "enter the code from the email" strings, shared with sign-in. */
  codeT: Dictionary["signIn"]["code"];
  /** The same for a code by text (used only when phone sign-in is on). */
  phoneCodeT: Pick<Dictionary["signIn"]["phone"], "codeLabel" | "codeHint" | "codeShort" | "codeWrong">;
  /** The page to come back to (already checked with returnPath on the page), e.g. the question someone was on. */
  next?: string | null;
};

/** What the preview remembers on this device. No birth date: only that the age check passed (LEX §6). */
type StoredProfile = {
  locale: Locale;
  adult: true;
  region: RegionChoice;
  topics: Category[];
  /** Empty when they signed up with a phone instead. */
  email: string;
  /** E.164, only for a phone sign-up (when phone sign-in is on). */
  phone?: string;
  consents: { terms: true; disclaimer?: { version: string; agreed?: true; readToEnd?: true }; dataLicensing: boolean; analytics: boolean; marketing: boolean; at: string };
};

const BLOCK_KEY = "consensa:age-blocked";
const STEP_KEY = "consensa:onboarding";

type Draft = { region: RegionChoice | null };

function readDraft(): Draft {
  try {
    const raw = window.sessionStorage.getItem(STEP_KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<Draft>;
      return { region: regionChoices.includes(d.region as RegionChoice) ? (d.region as RegionChoice) : null };
    }
  } catch {
    /* ignore */
  }
  return { region: null };
}

/**
 * Onboarding: 18+ check → region → account with four separate, unticked consents → done. The language comes from
 * the address (/en or /fr, picked from the browser), with the EN/FR switch in the header; no topics screen
 * (zack, 2026-12-20: fewer screens, and nothing used those choices yet).
 * Each step is one question with one action. Focus moves to the new step's heading so screen-reader and
 * keyboard users always know where they are. In preview mode nothing is sent anywhere; with accounts on, the
 * last step emails a link that finishes creating the account. With `next`, the link and the last step bring
 * people back to that page (the question they were on) instead of today.
 */
export function OnboardingFlow({ locale, t, regionNames, codeT, phoneCodeT, next = null }: Props) {
  const [step, setStep] = useState<Step>("age");
  const [blocked, setBlocked] = useState(false);
  const [draft, setDraft] = useState<Draft>({ region: null });
  const [saved, setSaved] = useState<StoredProfile | null>(null);
  const [linkFailed, setLinkFailed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [resent, setResent] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const ids = useId();

  // Resume: older links may carry ?step=age, which is the first screen anyway.
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(BLOCK_KEY) === "1") setBlocked(true);
    } catch {
      /* ignore */
    }
    setDraft(readDraft());
    const requested = new URLSearchParams(window.location.search).get("step");
    if (requested === "age") setStep("age");
    // Someone already signed in doesn't need to sign up again.
    if (accountsEnabled) {
      fetch("/api/session", { cache: "no-store" })
        .then((res) => (res.ok ? (res.json() as Promise<{ signedIn?: boolean }>) : null))
        .then((body) => setSignedIn(body?.signedIn === true))
        .catch(() => {});
    }
  }, []);

  /** Asks the server to email the code (after the quick bot check). Used for the first send, a resend and a retry. */
  const sendCode = useCallback(
    (profile: StoredProfile) => {
      const data: SignupMetadata = {
        consentVersion: CONSENT_VERSION,
        locale,
        adult: true,
        terms: true,
        region: profile.region,
        topics: profile.topics,
        dataLicensing: profile.consents.dataLicensing,
        analytics: profile.consents.analytics,
        marketing: profile.consents.marketing,
        disclaimer: { version: DISCLAIMER_VERSION, agreed: true, at: profile.consents.at },
      };
      setLinkFailed(null);
      setSending(true);
      setBotWidgetStrings(locale, t.botWidget);
      return solveBotCheck()
        .then((altcha) => fetch("/api/auth/sign-up", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(profile.phone ? { phone: profile.phone } : { email: profile.email }), data, altcha, ...(next ? { next } : {}) }) }))
        .then(async (res) => {
          const body = res.ok ? null : ((await res.json().catch(() => null)) as { error?: string } | null);
          setLinkFailed(res.ok ? null : (body?.error ?? `http_${res.status}`).replace(/\s/g, "_"));
          return res.ok;
        })
        .catch(() => {
          setLinkFailed("network");
          return false;
        })
        .finally(() => {
          setSending(false);
          setSentAt(Date.now());
        });
    },
    [locale, next, t.botWidget],
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STEP_KEY, JSON.stringify(draft));
    } catch {
      /* ignore */
    }
  }, [draft]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step, blocked]);

  const go = (to: Step) => setStep(to);
  const back = () => go(steps[Math.max(0, steps.indexOf(step) - 1)] ?? "age");

  if (signedIn && step !== "done") {
    return (
      <Panel headingRef={heading} title={t.signedIn.title} body={t.signedIn.body}>
        <Link href={landingPath(locale, next)} className="justify-self-start rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
          {t.signedIn.action}
        </Link>
      </Panel>
    );
  }

  if (blocked) {
    return (
      <Panel headingRef={heading} title={t.age.underTitle} body={t.age.underBody}>
        <Link href={`/${locale}`} className="justify-self-start rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
          {t.age.underAction}
        </Link>
      </Panel>
    );
  }

  const { current, total } = stepNumber(step);
  const progress = step === "done" ? null : (
    <div className="grid gap-2">
      <p className="m-0 text-caption font-semibold text-ink-2 tabular">{fill(t.stepOf, { current, total })}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label={fill(t.stepOf, { current, total })} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current}>
        <div className="h-full rounded-full bg-side-a transition-[width] duration-[var(--cn-duration-slow)] ease-[var(--cn-ease-out)]" style={{ width: `${(current / total) * 100}%` }} />
      </div>
    </div>
  );

  const backButton = (
    <button type="button" onClick={back} className="inline-flex min-h-11 items-center rounded-control px-3 text-body font-semibold text-ink-2 hover:bg-sunken hover:text-ink">
      {t.back}
    </button>
  );

  return (
    <div className="grid gap-6">
      {progress}

      {step === "age" && (
        <AgeStep
          t={t}
          headingRef={heading}
          back={<span />}
          onAdult={() => go("region")}
          onUnder={() => {
            try {
              window.sessionStorage.setItem(BLOCK_KEY, "1");
            } catch {
              /* ignore */
            }
            setBlocked(true);
          }}
        />
      )}

      {step === "region" && (
        <Panel headingRef={heading} title={t.region.title} body={t.region.body}>
          <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="sr-only">{t.region.legend}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {regionChoices.map((r) => (
                <label
                  key={r}
                  className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-4 py-3 text-body font-semibold has-[:checked]:border-ink has-[:checked]:bg-sunken has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--cn-focus)] ${
                    r === "none" ? "col-span-2 border-dashed border-line-strong sm:col-span-3" : "border-line"
                  }`}
                >
                  <input type="radio" name={`${ids}-region`} value={r} checked={draft.region === r} onChange={() => setDraft((d) => ({ ...d, region: r }))} className="size-4 accent-[var(--cn-side-a)]" />
                  {r === "none" ? t.region.none : regionNames[r]}
                </label>
              ))}
            </div>
          </fieldset>
          <Actions back={backButton}>
            <button type="button" disabled={!draft.region} onClick={() => go("account")} className="min-h-11 rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press disabled:cursor-not-allowed disabled:opacity-40">
              {t.next}
            </button>
          </Actions>
        </Panel>
      )}

      {step === "account" && (
        <AccountStep
          t={t}
          initial={saved}
          locale={locale}
          headingRef={heading}
          back={backButton}
          onDone={(contact, consents) => {
            const profile: StoredProfile = {
              locale,
              adult: true,
              region: draft.region ?? "none",
              topics: [],
              email: "email" in contact ? contact.email : "",
              ...("phone" in contact ? { phone: contact.phone } : {}),
              consents: { terms: true, disclaimer: { version: DISCLAIMER_VERSION, agreed: true }, ...consents, at: new Date().toISOString() },
            };
            try {
              window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
              window.sessionStorage.removeItem(STEP_KEY);
            } catch {
              /* storage blocked: the choices last for this visit */
            }
            setSaved(profile);
            go("done");
            if (!accountsEnabled) return;
            // The server checks the quick bot check, then sends the code (see /api/auth/sign-up).
            setResent(false);
            void sendCode(profile);
          }}
        />
      )}

      {/*
        With accounts on, the account isn't made until the code is entered, so this step says exactly that: the code box
        first (with its Open inbox button), then help (spam folder, a new code, change the address). The summary of choices and
        "Make your first call" belong to the preview only; with accounts on, the code lands people back where they were.
      */}
      {step === "done" && saved && accountsEnabled && (
        <Panel headingRef={heading} title={saved.phone ? t.check.phoneTitle : t.check.title} body={saved.phone ? fill(t.check.phoneBody, { phone: formatPhone(saved.phone) }) : fill(t.check.body, { email: saved.email })}>
          {linkFailed === "disposable" ? (
            // A throwaway address was refused before any account was made: back to the email step to use another one.
            <div className="grid gap-3">
              <p role="alert" className="m-0 rounded-control border border-[var(--cn-danger)] bg-sunken p-3 text-body-sm">
                {t.disposable}
              </p>
              <button type="button" onClick={() => { setLinkFailed(null); go("account"); }} className="min-h-11 justify-self-start rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
                {t.useAnother}
              </button>
            </div>
          ) : linkFailed ? (
            <div className="grid gap-3">
              <p role="alert" className="m-0 rounded-control border border-[var(--cn-danger)] bg-sunken p-3 text-body-sm">
                {`${t.failed} ${fill(t.errorCode, { code: linkFailed })}`}
              </p>
              <button type="button" disabled={sending} onClick={() => void sendCode(saved)} className="min-h-11 justify-self-start rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 disabled:opacity-60 press">
                {t.check.retry}
              </button>
            </div>
          ) : (
            saved.phone ? (
              <CodeEntry t={{ ...codeT, label: phoneCodeT.codeLabel, hint: phoneCodeT.codeHint, short: phoneCodeT.codeShort, wrong: phoneCodeT.codeWrong }} phone={saved.phone} landing={landingPath(locale, next)} />
            ) : (
              <CodeEntry t={codeT} email={saved.email} landing={landingPath(locale, next)} />
            )
          )}
          <MailHelp t={t} byText={Boolean(saved.phone)} sending={sending} sentAt={sentAt} resent={resent} failed={Boolean(linkFailed)} onResend={() => void sendCode(saved).then((ok) => setResent(ok))} />
          {linkFailed !== "disposable" && (
          <button type="button" onClick={() => go("account")} className="inline-flex min-h-11 items-center justify-self-start rounded-control px-3 text-body-sm font-semibold text-link underline underline-offset-2 hover:bg-sunken">
            {saved.phone ? t.check.wrongPhone : t.check.wrongEmail}
          </button>
          )}
        </Panel>
      )}

      {step === "done" && saved && !accountsEnabled && (
        <>
          <Panel headingRef={heading} title={t.done.title} body={t.done.body}>
            <dl className="m-0 grid rounded-card border border-line bg-surface shadow-card">
              <Row term={t.done.language} value={saved.locale === "fr" ? t.language.fr : t.language.en} />
              <Row term={t.done.region} value={saved.region === "none" ? t.region.none : regionNames[saved.region]} />
              <Row
                term={t.done.summary}
                value={fill(t.done.consents, { data: saved.consents.dataLicensing ? t.done.yes : t.done.no, analytics: saved.consents.analytics ? t.done.yes : t.done.no, marketing: saved.consents.marketing ? t.done.yes : t.done.no })}
              />
            </dl>
            <Link href={landingPath(locale, next)} className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press sm:justify-self-start">
              {t.done.action}
              <Icon name="arrow" className="size-4" />
            </Link>
          </Panel>
          <p className="m-0 text-caption text-ink-2">{t.previewNote}</p>
        </>
      )}
    </div>
  );
}

/** How long before "Send a new code" works again, so a double tap doesn't burn Supabase's hourly email limit. */
const RESEND_WAIT_MS = 60_000;

function MailHelp({
  t,
  byText,
  sending,
  sentAt,
  resent,
  failed,
  onResend,
}: {
  t: Dictionary["onboarding"];
  /** A code by text: no spam folder to check. */
  byText: boolean;
  sending: boolean;
  sentAt: number;
  resent: boolean;
  failed: boolean;
  onResend: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const wait = sentAt ? Math.max(0, Math.ceil((sentAt + RESEND_WAIT_MS - now) / 1000)) : 0;
  return (
    <div className="grid gap-3 border-t border-line pt-5">
      {!failed && !byText && <p className="m-0 text-body-sm text-ink-2">{t.check.spam}</p>}
      {!failed && (
        <button type="button" disabled={sending || wait > 0} onClick={onResend} className="min-h-11 justify-self-start rounded-control border border-line px-4 py-2 text-body-sm font-semibold tabular hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-60">
          {wait > 0 ? fill(t.check.resendIn, { seconds: wait }) : t.check.resend}
        </button>
      )}
      <p role="status" className="m-0 text-body-sm text-ink-2">
        {resent && !failed ? t.check.resent : ""}
      </p>
    </div>
  );
}

function Panel({ headingRef, title, body, children }: { headingRef: React.RefObject<HTMLHeadingElement | null>; title: string; body: string; children: ReactNode }) {
  return (
    <section className="grid gap-6">
      <div className="grid gap-2">
        <h2 ref={headingRef} tabIndex={-1} className="m-0 font-display text-headline font-extrabold tracking-tight text-balance outline-none">
          {title}
        </h2>
        <p className="m-0 text-body-lg text-ink-2">{body}</p>
      </div>
      {children}
    </section>
  );
}

function Actions({ back, children }: { back: ReactNode; children: ReactNode }) {
  return <div className="flex flex-wrap-reverse items-center justify-between gap-3 border-t border-line pt-5">{back}{children}</div>;
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="grid gap-1 border-b border-line py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-body-sm text-ink-2">{term}</dt>
      <dd className="m-0 text-body-sm font-semibold">{value}</dd>
    </div>
  );
}

function AgeStep({ t, headingRef, back, onAdult, onUnder }: { t: Dictionary["onboarding"]; headingRef: React.RefObject<HTMLHeadingElement | null>; back: ReactNode; onAdult: () => void; onUnder: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const ids = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setError(true);
      return;
    }
    if (isAdult(value, todayInToronto())) onAdult();
    else onUnder();
  }

  return (
    <Panel headingRef={headingRef} title={t.age.title} body={t.age.body}>
      <form onSubmit={submit} noValidate className="grid gap-5">
        <div className="grid gap-2">
          <label htmlFor={`${ids}-dob`} className="text-body font-semibold">
            {t.age.label}
          </label>
          <input
            id={`${ids}-dob`}
            type="date"
            value={value}
            max={todayInToronto()}
            min="1900-01-01"
            autoComplete="bday"
            aria-invalid={error || undefined}
            aria-describedby={error ? `${ids}-err` : undefined}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
            }}
            className="h-12 w-full max-w-xs rounded-control border border-control bg-surface px-3 text-body text-ink aria-[invalid]:border-[var(--cn-danger)]"
          />
          {error && (
            <p id={`${ids}-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
              {t.age.invalid}
            </p>
          )}
        </div>
        <Actions back={back}>
          <button type="submit" className="min-h-11 rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
            {t.next}
          </button>
        </Actions>
      </form>
    </Panel>
  );
}

function AccountStep({
  t,
  initial,
  locale,
  headingRef,
  back,
  onDone,
}: {
  t: Dictionary["onboarding"];
  /** What they entered before, when they come back from "Wrong email? Change it": nothing to tick or read again. */
  initial: { email: string; phone?: string; consents: { dataLicensing: boolean; analytics: boolean; marketing: boolean } } | null;
  locale: Locale;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  back: ReactNode;
  onDone: (contact: { email: string } | { phone: string }, consents: { dataLicensing: boolean; analytics: boolean; marketing: boolean }) => void;
}) {
  // Phone first when it's on (zack, 2026-12-23), with email one tap away. Off: email only, as before.
  const [byPhone, setByPhone] = useState(phoneSignInOn && (initial ? Boolean(initial.phone) : true));
  const [phone, setPhone] = useState(initial?.phone ? formatPhone(initial.phone) : "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [left, setLeft] = useState(false);
  const [terms, setTerms] = useState(Boolean(initial));
  const [dataLicensing, setDataLicensing] = useState(initial?.consents.dataLicensing ?? false);
  const [analytics, setAnalytics] = useState(initial?.consents.analytics ?? false);
  const [marketing, setMarketing] = useState(initial?.consents.marketing ?? false);
  const [errors, setErrors] = useState<{ email?: boolean; phone?: boolean; terms?: boolean }>({});
  const phoneRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
  const ids = useId();

  function submit(e: FormEvent) {
    e.preventDefault();
    const e164 = byPhone ? canadianPhone(phone) : null;
    const emailOk = !byPhone && emailSchema.safeParse(email.trim()).success;
    const next = { email: !byPhone && !emailOk, phone: byPhone && !e164, terms: !terms };
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.phone) return phoneRef.current?.focus();
    if (next.terms) return termsRef.current?.focus();
    // Marketing is email only (CASL), so a phone account never has it.
    if (e164) onDone({ phone: e164 }, { dataLicensing, analytics, marketing: false });
    else onDone({ email: email.trim() }, { dataLicensing, analytics, marketing });
  }

  const linkClass = "font-semibold text-link underline underline-offset-2";
  const termLinks = {
    terms: { href: `/${locale}/terms`, label: t.account.termsLink },
    disclaimer: { href: `/${locale}/disclaimer`, label: t.account.disclaimerLink },
    privacy: { href: `/${locale}/privacy`, label: t.account.privacyLink },
  };

  return (
    <Panel headingRef={headingRef} title={t.account.title} body={byPhone ? t.account.phoneBody : t.account.body}>
      <form onSubmit={submit} noValidate className="grid gap-6">
        {byPhone ? (
        <div className="grid gap-2">
          <label htmlFor={`${ids}-phone`} className="text-body font-semibold">
            {t.account.phone}
          </label>
          <div className="flex items-stretch gap-2">
            <span className="inline-flex h-12 items-center rounded-control border border-line bg-sunken px-3 text-body font-semibold text-ink-2 tabular" aria-hidden="true">
              +1
            </span>
            <input
              ref={phoneRef}
              id={`${ids}-phone`}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={errors.phone || undefined}
              aria-describedby={`${ids}-phone-hint${errors.phone ? ` ${ids}-phone-err` : ""}`}
              className="h-12 w-full rounded-control border border-control bg-surface px-3 text-body text-ink tabular aria-[invalid]:border-[var(--cn-danger)]"
            />
          </div>
          <p id={`${ids}-phone-hint`} className="m-0 text-caption text-ink-2">
            {t.account.phoneHint}
            <span className="block">{t.account.phoneRates}</span>
          </p>
          {errors.phone && (
            <p id={`${ids}-phone-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
              {t.account.phoneInvalid}
            </p>
          )}
          <SwitchContact label={t.account.useEmail} onSwitch={() => { setByPhone(false); setErrors({}); }} />
        </div>
        ) : (
        <div className="grid gap-2">
          <label htmlFor={`${ids}-email`} className="text-body font-semibold">
            {t.account.email}
          </label>
          <input
            ref={emailRef}
            id={`${ids}-email`}
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setLeft(true)}
            aria-invalid={errors.email || undefined}
            aria-describedby={`${ids}-email-hint${errors.email ? ` ${ids}-email-err` : ""}`}
            className="h-12 w-full rounded-control border border-control bg-surface px-3 text-body text-ink aria-[invalid]:border-[var(--cn-danger)]"
          />
          <p id={`${ids}-email-hint`} className="m-0 text-caption text-ink-2">
            {t.account.emailHint}
          </p>
          {errors.email && (
            <p id={`${ids}-email-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
              {t.account.emailInvalid}
            </p>
          )}
          <EmailSuggestion email={email} show={left} t={t.account} onUse={setEmail} />
          {phoneSignInOn && <SwitchContact label={t.account.usePhone} onSwitch={() => { setByPhone(true); setErrors({}); }} />}
        </div>
        )}

        {/*
          One required tick for the Terms and the disclaimer (Sean and LEX, 2026-12-22): the disclaimer is part of the
          Terms, linked in the label, and a one-line summary sits under it. No scroll box, no pop-up. The sign-up saves
          which disclaimer version was agreed to.
        */}
        <div className="grid gap-2">
          <Consent
            id={`${ids}-terms`}
            inputRef={termsRef}
            checked={terms}
            onChange={setTerms}
            invalid={errors.terms}
            errorId={`${ids}-terms-err`}
            tag={t.account.agreeSummary}
          >
            <LinkedText text={t.account.terms} links={termLinks} className={linkClass} newTab />
          </Consent>
          {errors.terms && (
            <p id={`${ids}-terms-err`} className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
              {t.account.termsRequired}
            </p>
          )}
          {/* Both versions of the Terms, side by side (Charter of the French Language: French is always on offer). */}
          <p className="m-0 text-caption">
            <Link href={`/${locale === "fr" ? "en" : "fr"}/terms`} hrefLang={locale === "fr" ? "en" : "fr"} lang={locale === "fr" ? "en" : "fr"} target="_blank" className="text-link underline underline-offset-2">
              {t.account.otherTermsLink}
            </Link>
          </p>
        </div>

        <fieldset className="m-0 grid gap-3 border-0 p-0" aria-describedby={`${ids}-consents-hint`}>
          <legend className="mb-1 text-body font-semibold">{t.account.optionalLegend}</legend>
          <p id={`${ids}-consents-hint`} className="m-0 text-caption text-ink-2">
            {t.account.consentsHint}
          </p>

          <Consent id={`${ids}-data`} checked={dataLicensing} onChange={setDataLicensing} tag={t.account.optional}>
            {t.account.dataLicensing}
          </Consent>
          <Consent id={`${ids}-stats`} checked={analytics} onChange={setAnalytics} tag={t.account.optional}>
            {t.account.analytics}
          </Consent>
          {!byPhone && (
            <Consent id={`${ids}-mkt`} checked={marketing} onChange={setMarketing} tag={t.account.optional}>
              {t.account.marketing}
            </Consent>
          )}
        </fieldset>

        <Actions back={back}>
          <button type="submit" className="min-h-11 rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
            {t.account.submit}
          </button>
        </Actions>
      </form>
    </Panel>
  );
}

function Consent({
  id,
  checked,
  onChange,
  children,
  tag,
  invalid,
  errorId,
  inputRef,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: ReactNode;
  tag?: string;
  invalid?: boolean;
  errorId?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className={`flex gap-3 rounded-control border p-4 ${invalid ? "border-[var(--cn-danger)]" : "border-line"} bg-surface`}>
      <input
        ref={inputRef}
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? errorId : undefined}
        className="mt-0.5 size-5 shrink-0 accent-[var(--cn-side-a)]"
      />
      <label htmlFor={id} className="grid gap-1 text-body-sm text-ink">
        <span>{children}</span>
        {tag && <span className="text-caption text-ink-2">{tag}</span>}
      </label>
    </div>
  );
}

function SwitchContact({ label, onSwitch }: { label: string; onSwitch: () => void }) {
  return (
    <button type="button" onClick={onSwitch} className="inline-flex min-h-11 items-center justify-self-start rounded-control px-1 text-body-sm font-semibold text-link underline underline-offset-2 hover:bg-sunken">
      {label}
    </button>
  );
}
