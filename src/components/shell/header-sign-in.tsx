"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import { headerSignInHref } from "@/lib/return-path";
import { accountsEnabled } from "@/lib/supabase/env";
import { Icon } from "./icons";

type Props = { locale: Locale; label: string; accountLabel: string };

/**
 * The header's sign-in button. From a question page or onboarding it carries `next`, so signing in comes back there.
 * Once someone is signed in it becomes "My account" (their record and account settings). The header stays in place
 * across in-app navigation, so the yes/no check (/api/session: no email, no id) runs once per page load.
 */
export function HeaderSignIn(props: Props) {
  const signedIn = useSignedIn();
  if (signedIn) {
    return (
      <Link href={`/${props.locale}/record#account`} className={`${buttonClass} gap-2`}>
        <Icon name="record" className="size-4" />
        {props.accountLabel}
      </Link>
    );
  }
  // useSearchParams needs a Suspense boundary on static pages; the fallback already knows the path, just not the query.
  return (
    <Suspense fallback={<SignInLink {...props} next={null} />}>
      <WithNext {...props} />
    </Suspense>
  );
}

function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!accountsEnabled) return;
    let live = true;
    fetch("/api/session", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ signedIn?: boolean }>) : null))
      .then((body) => {
        if (live) setSignedIn(body?.signedIn === true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return signedIn;
}

const buttonClass =
  "ml-1 hidden whitespace-nowrap rounded-control bg-ink px-3 py-2 text-body-sm font-bold text-paper transition-opacity duration-[var(--cn-duration-fast)] hover:opacity-90 lg:inline-flex lg:items-center";

function WithNext(props: Props) {
  const next = useSearchParams()?.get("next") ?? null;
  return <SignInLink {...props} next={next} />;
}

function SignInLink({ locale, label, next }: Props & { next: string | null }) {
  const pathname = usePathname() ?? `/${locale}`;
  return (
    <Link href={headerSignInHref(locale, pathname, next)} className={buttonClass}>
      {label}
    </Link>
  );
}
