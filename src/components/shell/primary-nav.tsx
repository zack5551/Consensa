"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { Icon } from "./icons";
import { activeNav, localeHref, navItems, type NavKey } from "./nav-items";

type Props = { locale: Locale; labels: Record<NavKey, string>; navLabel: string };

/** Desktop and tablet: the five destinations in one pill in the header, the current one filled. Hidden on phones, where the tab bar takes over. */
export function PrimaryNav({ locale, labels, navLabel }: Props) {
  const active = activeNav(usePathname() ?? "", locale);
  return (
    <nav aria-label={navLabel} className="hidden md:block">
      <ul className="m-0 flex list-none items-center gap-0 rounded-full bg-surface p-0.5 shadow-card lg:gap-0.5 lg:p-1">
        {navItems.map((item) => {
          const current = active === item.key;
          return (
            <li key={item.key}>
              <Link
                href={localeHref(locale, item.path)}
                aria-current={current ? "page" : undefined}
                className={`inline-flex h-9 items-center whitespace-nowrap rounded-full px-2 lg:px-4 text-caption lg:text-body-sm font-semibold transition-colors duration-[var(--cn-duration-fast)] ${
                  current ? "bg-ink text-paper" : "text-ink-2 hover:bg-sunken hover:text-ink"
                }`}
              >
                {labels[item.key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Phones: a floating bottom tab bar, thumb-reachable, --app-tab-bar-height tall (globals.css), lifted off the edge by
 * --app-tab-bar-gap above the home-indicator inset. The current tab's icon sits in a filled pill.
 * html's scroll padding uses the same size, so a focused control never sits behind the bar.
 * Labels come from nav.short (one word each) so they fit five across at 320px in French.
 */
export function TabBar({ locale, labels, navLabel }: Props) {
  const active = activeNav(usePathname() ?? "", locale);
  return (
    <nav aria-label={navLabel} className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+var(--app-tab-bar-gap))] z-40 rounded-card border border-line bg-surface/95 shadow-[var(--cn-shadow-lg)] backdrop-blur md:hidden">
      <ul className="m-0 grid list-none grid-cols-5 p-0">
        {navItems.map((item) => {
          const current = active === item.key;
          return (
            <li key={item.key} className="min-w-0">
              <Link
                href={localeHref(locale, item.path)}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-tab-bar flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-center text-[length:var(--cn-text-caption)] leading-tight font-semibold ${
                  current ? "text-ink" : "text-ink-2"
                }`}
              >
                <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors duration-[var(--cn-duration-fast)] ${current ? "bg-ink text-paper" : ""}`}>
                  <Icon name={item.icon} className="size-5" />
                </span>
                <span className="max-w-full whitespace-nowrap tracking-tight">{labels[item.key]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
