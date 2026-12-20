"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/en";
import { PROFILE_STORAGE_KEY } from "@/lib/onboarding";
import { accountsEnabled } from "@/lib/supabase/env";

/** Set for the rest of the visit (this tab) once the reminder has shown, or right after sign-up. */
export const WELCOME_BACK_KEY = "consensa:welcome-back";

/** Pages where the reminder never opens: sign-up and sign-in carry the disclaimer themselves. */
const quietPaths = ["/welcome", "/sign-in"];

async function signedIn(): Promise<boolean> {
  if (!accountsEnabled) {
    // The preview has no accounts: someone who finished onboarding on this device stands in for a signed-in person.
    try {
      const profile = JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "null") as { email?: unknown } | null;
      return typeof profile?.email === "string";
    } catch {
      return false;
    }
  }
  const res = await fetch("/api/session", { cache: "no-store" }).catch(() => null);
  const body = res?.ok ? ((await res.json().catch(() => null)) as { signedIn?: unknown } | null) : null;
  return body?.signedIn === true;
}

/**
 * The "welcome back" reminder (zack, 2026-12-20): when a signed-in person opens CANsensus at the start of a visit,
 * a centred card repeats the disclaimer's key points with one button to close it. Once per visit (per tab), never on
 * sign-up or sign-in, and Escape, the button or a tap outside closes it. A native modal dialog keeps focus inside
 * and gives it back when it closes.
 */
export function WelcomeBack({ locale, t }: { locale: Locale; t: Dictionary["welcomeBack"] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const quiet = quietPaths.some((p) => path?.startsWith(`/${locale}${p}`));

  useEffect(() => {
    if (quiet) return;
    try {
      if (window.sessionStorage.getItem(WELCOME_BACK_KEY)) return;
    } catch {
      return; // storage blocked: don't risk showing it on every page
    }
    let cancelled = false;
    void signedIn().then((yes) => {
      if (cancelled || !yes) return;
      try {
        window.sessionStorage.setItem(WELCOME_BACK_KEY, "1");
      } catch {
        /* still show it once */
      }
      setOpen(true);
    });
    return () => {
      cancelled = true;
    };
  }, [quiet]);

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      ok.current?.focus(); // the one action, ready for Enter
    }
  }, [open]);

  if (!open) return null;
  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby="welcome-back-title"
      onClose={() => setOpen(false)}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-0 text-ink shadow-card backdrop:bg-ink/45"
    >
      <div className="grid gap-4 p-6">
        <h2 id="welcome-back-title" className="m-0 font-display text-title font-bold tracking-tight">
          {t.title}
        </h2>
        <p className="m-0 text-body text-ink-2">{t.body}</p>
        <ul className="m-0 grid list-disc gap-2 pl-5 text-body-sm font-semibold text-ink">
          {t.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <Link href={`/${locale}/disclaimer`} onClick={close} className="w-fit text-body-sm font-semibold text-link underline underline-offset-2">
          {t.more}
        </Link>
        <button ref={ok} type="button" onClick={close} className="min-h-12 w-full rounded-control bg-ink px-5 py-3 text-body font-bold text-paper hover:opacity-90 press">
          {t.ok}
        </button>
      </div>
    </dialog>
  );
}
