import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Photo } from "@/content/photos";
import type { Category } from "@/lib/question";

type Props = {
  photo: Photo | undefined;
  locale: Locale;
  /** The question's topic: picks our own topic artwork when there is no photo yet. */
  category: Category;
  /** Tailwind aspect class for the slot, e.g. "aspect-[4/3]". */
  aspect: string;
  /** Rendered widths, for the browser to pick a file size. */
  sizes: string;
  /** A drawing of the question's own (src/content/drawings.ts), used when there is no photo. */
  drawing?: string;
  /** The lead picture loads first. */
  priority?: boolean;
  className?: string;
};

/**
 * Our own topic artwork (public/art, drawn for CANsensus in PRISM's colours, Dec 22 2026): no licence, credit or
 * source log needed, and no people, logos or crests. Movies & TV and Culture share the theatre panel.
 */
const art: Record<Category, string> = {
  economy: "economy",
  "cost-of-living": "cost-of-living",
  housing: "housing",
  policy: "politics",
  "canada-world": "canada-world",
  hockey: "hockey",
  sports: "sports",
  "movies-tv": "culture",
  music: "music",
  culture: "culture",
  tech: "tech-ai",
  science: "science",
  weather: "weather",
  travel: "travel",
};

/** A front-page picture slot: the editor's photo when there is one, otherwise the topic's artwork. Decorative art has no alt text. */
export function FrontPhoto({ photo, locale, category, aspect, sizes, drawing, priority = false, className = "" }: Props) {
  return (
    <div className={`relative overflow-hidden rounded-card bg-sunken ${aspect} ${className}`}>
      {photo ? (
        <Image src={`/photos/${photo.id}.jpg`} alt={photo.alt[locale]} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <Image src={drawing ? `/art/q/${drawing}.svg` : `/art/${art[category]}.svg`} alt="" fill sizes={sizes} priority={priority} unoptimized className="object-cover" />
      )}
    </div>
  );
}
