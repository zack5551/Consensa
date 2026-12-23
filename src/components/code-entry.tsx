"use client";

import { useId, useState, type FormEvent } from "react";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { inboxFor } from "@/lib/email-inbox";
import { fill } from "@/lib/text";

/** What a person types or pastes: the digits only, so "123 456" and "123-456" both work. */
export function codeDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 10);
}

/**
 * "Or enter the code": the sign-in email carries a short code beside the link. Typing it signs the person in on the
 * device they're already on, which matters on phones, where a mail app often opens the link in its own browser.
 * `landing` is where to go after (already checked). `autoComplete="one-time-code"` lets phones offer the code from the
 * email. Shown only when accounts are on, since the preview sends no email. With `phone` instead of `email`, it checks
 * the code from the text (the caller passes the text's wording in `t`).
 */
export function CodeEntry({ t, email, phone, landing }: { t: Dictionary["signIn"]["code"]; landing: string } & ({ email: string; phone?: undefined } | { phone: string; email?: undefined })) {
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<"short" | "wrong" | "slow" | "failed" | null>(null);
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const ids = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || done) return;
    if (code.length < 6) {
      setProblem("short");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/auth/verify-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(phone ? { phone } : { email }), code, next: landing }) });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; to?: string; error?: string } | null;
      if (res.ok && body?.ok && typeof body.to === "string" && body.to.startsWith("/") && !body.to.startsWith("//")) {
        setDone(true);
        // A full page load, so every part of the site sees the new session.
        window.location.assign(body.to);
        return;
      }
      if (res.status === 429) setProblem("slow");
      else if (res.status === 400) setProblem("wrong");
      else {
        setProblem("failed");
        setFailedCode((body?.error ?? `http_${res.status}`).replace(/\s/g, "_"));
      }
    } catch {
      setProblem("failed");
      setFailedCode("network");
    }
    setBusy(false);
  }

  const inbox = email ? inboxFor(email) : null;
  const message = problem === "short" || problem === "wrong" ? t[problem] : problem === "slow" ? t.slow : problem === "failed" ? `${t.failed} ${fill(t.errorCode, { code: failedCode ?? "unknown" })}` : null;

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 border-t border-line pt-5">
      <div className="grid gap-2">
        <label htmlFor={`${ids}-code`} className="text-body font-semibold">
          {t.label}
        </label>
        <p id={`${ids}-hint`} className="m-0 text-body-sm text-ink-2">
          {t.hint}
        </p>
        <input
          id={`${ids}-code`}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="go"
          spellCheck={false}
          maxLength={14}
          value={code}
          onChange={(e) => {
            setCode(codeDigits(e.target.value));
            setProblem(null);
          }}
          aria-invalid={problem === "short" || problem === "wrong" || undefined}
          aria-describedby={message ? `${ids}-hint ${ids}-err` : `${ids}-hint`}
          className="h-12 w-full max-w-56 rounded-control border border-control bg-surface px-3 font-display text-title tabular tracking-widest text-ink aria-[invalid]:border-[var(--cn-danger)]"
        />
        {message && (
          <p id={`${ids}-err`} role="alert" className="m-0 text-body-sm font-semibold text-[var(--cn-danger)]">
            {message}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={busy || done} aria-busy={busy || done || undefined} className="min-h-11 justify-self-start rounded-full bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 disabled:opacity-60 press">
        {busy || done ? t.checking : t.submit}
      </button>
      {/* A shortcut to the inbox for the big providers only: a plain link, opened in a new tab so this screen stays put. */}
      {inbox && (
        <a href={inbox.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-control border border-line px-4 py-2 text-body font-semibold hover:bg-sunken press">
          {fill(t.openInbox, { inbox: inbox.name })}
        </a>
      )}
      </div>
    </form>
  );
}
