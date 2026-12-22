/*
 * Screen: disclaimer (LEX, 2026-12-19).
 * One message: results are free crowd forecasts, not scientific polls, and never advice.
 * One action: read it (and come back to make a call). A lawyer is still reviewing this text before launch.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LinkedText } from "@/components/linked-text";
import { ScreenView } from "@/components/screen-view";
import { localeHref } from "@/components/shell/nav-items";
import { isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { pageAlternates } from "@/lib/alternates";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return {
    title: getDictionary(locale).disclaimerPage.title, description: getDictionary(locale).meta.disclaimerDescription,
    alternates: pageAlternates(locale, "/disclaimer"),
  };
}

export default async function DisclaimerPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale).disclaimerPage;
  return (
    <>
      <ScreenView locale={locale} screen="disclaimer" />
      <article className="mx-auto grid max-w-[720px] gap-8">
        <header className="grid gap-3">
          <h1 className="m-0 font-display text-headline font-extrabold tracking-tight text-balance sm:text-display">{t.title}</h1>
          <p className="m-0 text-body-lg text-ink-2">
            <LinkedText text={t.intro} links={{ terms: { href: localeHref(locale, "/terms"), label: t.termsLink } }} />
          </p>
          <p role="note" className="m-0 rounded-control border border-line bg-sunken p-3 text-body-sm text-ink">
            {t.draft}
          </p>
        </header>
        <ol className="m-0 grid list-none rounded-card border border-line bg-surface shadow-card px-4 sm:px-5">
          {t.sections.map((section, i) => (
            <li key={section.title} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 border-b border-line py-5">
              <span className="font-display text-title font-bold leading-none text-ink-3 tabular" aria-hidden="true">
                {i + 1}
              </span>
              <div className="grid gap-1">
                <h2 className="m-0 font-display text-title-sm font-bold text-balance">{section.title}</h2>
                <p className="m-0 text-body text-ink-2">{section.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <section className="grid gap-1">
          <h2 className="m-0 font-display text-title-sm font-bold">{t.contactTitle}</h2>
          <p className="m-0 text-body text-ink-2">
            <LinkedText text={t.contact} links={{ privacy: { href: localeHref(locale, "/privacy"), label: t.privacyLink } }} />
          </p>
        </section>
      </article>
    </>
  );
}
