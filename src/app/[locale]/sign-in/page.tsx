/*
 * Screen: sign in.
 * One message: no password, just a code (by text when phone is on, else by email).
 * One action: send me a code.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScreenView } from "@/components/screen-view";
import { SignInForm, type SignInNotice } from "@/components/sign-in-form";
import { isLocale, type Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { isQuestionPath } from "@/lib/return-path";
import { returnPath } from "@/lib/supabase/config";
import { phoneSignInOn } from "@/lib/sign-in-options";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getDictionary(locale).signIn.title,
    robots: { index: false },
  };
}

export default async function SignInPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ link?: string | string[]; next?: string | string[] }> }) {
  const { locale: raw } = await params;
  const { link, next } = await searchParams;
  if (!isLocale(raw)) notFound();
  const locale: Locale = raw;
  const t = getDictionary(locale);
  const back = typeof next === "string" ? returnPath(next) : null;
  const notice: SignInNotice = link === "expired" || link === "other-device" || link === "google-no-account" || link === "google-failed" ? link : null;

  return (
    <div className="mx-auto grid w-full max-w-[440px] gap-6 py-4 sm:py-12">
      <ScreenView locale={locale} screen="signIn" />
      <header className="grid gap-3">
        <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance">{t.signIn.title}</h1>
        <p className="m-0 text-body-lg text-ink-2">{phoneSignInOn ? t.signIn.bodyPhone : t.signIn.body}</p>
        {isQuestionPath(back) && <p className="m-0 text-caption text-ink-2">{t.signIn.backToQuestion}</p>}
      </header>
      <div className="rounded-card border border-line bg-surface shadow-card p-5 sm:p-6">
        <SignInForm locale={locale} t={t.signIn} legal={t.legal} bot={t.onboarding.botWidget} notice={notice} next={back} />
      </div>
      <p className="m-0 text-caption text-ink-2">{t.legal.footer}</p>
    </div>
  );
}
