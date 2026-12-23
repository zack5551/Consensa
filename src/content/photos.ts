import type { Category, Question } from "@/lib/question";

/**
 * The front page's photo library (homepage Option A, zack 2026-12-23).
 *
 * Rules (LEX, 2026-12-23):
 * - Free Unsplash photos only (never Unsplash+), downloaded by hand and served from /public/photos. Never hotlinked:
 *   a hotlinked photo would send every reader's IP outside Canada (CLAUDE.md rule 7).
 * - No faces, logos or jerseys. EXIF and GPS stripped before the file is added.
 * - Alt text describes the scene ("Snowy street in Montréal"), never claims to show the event in the question.
 * - Each entry keeps where it came from: page URL, photographer and download date.
 */
export type Photo = {
  /** The file is /public/photos/{id}.jpg. */
  id: string;
  topic: Category;
  alt: { en: string; fr: string };
  source: { url: string; photographer: string; downloaded: string };
};

export const photos: readonly Photo[] = [];

/** An editor's pick for one question, by slug. Questions without one get a photo from their topic. */
export const questionPhotos: Readonly<Record<string, string>> = {};

/** A small, stable number from a slug, so a question keeps the same topic photo on every visit. */
function slugHash(slug: string): number {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** The photo for a question: the editor's pick, else one from its topic, else none (the slot shows a plain panel). */
export function photoFor(q: Pick<Question, "slug" | "category">, library: readonly Photo[] = photos, picks: Readonly<Record<string, string>> = questionPhotos): Photo | undefined {
  const picked = picks[q.slug];
  if (picked) {
    const photo = library.find((p) => p.id === picked);
    if (photo) return photo;
  }
  const topic = library.filter((p) => p.topic === q.category);
  return topic.length > 0 ? topic[slugHash(q.slug) % topic.length] : undefined;
}
