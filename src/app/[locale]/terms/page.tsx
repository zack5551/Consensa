/*
 * Screen: terms summary.
 * One message: it's free, nothing has cash value, and calls are your own.
 * One action: read it (and come back to make a call). The lawyer-reviewed full text replaces the draft notice before launch.
 */
import type { Metadata } from "next";
import { pageAlternates } from "@/lib/alternates";
import { notFound } from "next/navigation";
import { LegalSummary } from "@/components/legal-summary";
import { LinkedText } from "@/components/linked-text";
import { localeHref } from "@/components/shell/nav-items";
import { ScreenView } from "@/components/screen-view";
import { TermsReview } from "@/components/terms-review";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { socialVotingOn } from "@/lib/social-voting/env";

const UPDATED_ON = "2026-11-19T12:00:00Z";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getDictionary(locale).legalPages.terms.title, description: getDictionary(locale).meta.termsDescription,
    alternates: pageAlternates(locale, "/terms"),
  };
}

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const t = d.legalPages;
  // LEX's linked-account rows describe a collection that only exists with social voting, so they show only while it is on.
  const hidden: readonly string[] = socialVotingOn() ? [] : ["social"];
  const points = Object.fromEntries(Object.entries(t.terms.points).filter(([k]) => !hidden.includes(k)));
  return (
    <>
      <ScreenView locale={locale} screen="terms" />
      <TermsReview locale={locale} t={t.termsReview} />
      <LegalSummary locale={locale} title={t.terms.title} intro={t.terms.intro} draft={t.draft} updated={t.updated} updatedOn={UPDATED_ON} points={points} />
      <p className="mx-auto mt-8 max-w-[720px] text-body text-ink-2">
        <LinkedText text={d.legal.termsDisclaimer} links={{ disclaimer: { href: localeHref(locale, "/disclaimer"), label: d.legal.disclaimerTitleLink } }} />
      </p>
    </>
  );
}
