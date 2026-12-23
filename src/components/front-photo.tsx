import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Photo } from "@/content/photos";

type Props = {
  photo: Photo | undefined;
  locale: Locale;
  /** The topic's name, shown quietly on the plain panel when there is no photo yet. */
  topic: string;
  /** Tailwind aspect class for the slot, e.g. "aspect-[4/3]". */
  aspect: string;
  /** Rendered widths, for the browser to pick a file size. */
  sizes: string;
  /** The lead photo loads first. */
  priority?: boolean;
  className?: string;
};

/** A front-page photo slot. With no photo yet, a plain sunken panel with the topic name keeps the layout steady. */
export function FrontPhoto({ photo, locale, topic, aspect, sizes, priority = false, className = "" }: Props) {
  if (!photo) {
    return (
      <div aria-hidden="true" className={`grid place-items-center overflow-hidden rounded-card bg-sunken ${aspect} ${className}`}>
        <span className="font-display text-title-sm font-bold text-ink-3">{topic}</span>
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden rounded-card bg-sunken ${aspect} ${className}`}>
      <Image src={`/photos/${photo.id}.jpg`} alt={photo.alt[locale]} fill sizes={sizes} priority={priority} className="object-cover" />
    </div>
  );
}
