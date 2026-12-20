import Link from "next/link";
import { Fragment } from "react";

type Links = Record<string, { href: string; label: string }>;

/**
 * Renders a dictionary sentence whose {name} placeholders are links, so the words around a link stay in one
 * translatable string. Unknown placeholders are left as-is so missing data is visible in review.
 */
export function LinkedText({
  text,
  links,
  className = "font-semibold text-ink underline underline-offset-4",
  newTab = false,
}: {
  text: string;
  links: Links;
  className?: string;
  /** Opens links in a new tab, so a half-filled form isn't lost. */
  newTab?: boolean;
}) {
  const parts = text.split(/(\{\w+\})/);
  return (
    <>
      {parts.map((part, i) => {
        const link = /^\{\w+\}$/.test(part) ? links[part.slice(1, -1)] : undefined;
        return link ? (
          <Link key={i} href={link.href} className={className} target={newTab ? "_blank" : undefined}>
            {link.label}
          </Link>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        );
      })}
    </>
  );
}
