import { dayText } from "@/lib/board";
import type { Dictionary } from "@/i18n/dictionaries/en";

type DayStrings = Pick<Dictionary["board"], "dayUp" | "dayUpOne" | "dayDown" | "dayDownOne">;

/**
 * "▲ Up 7 pts since yesterday" beside an open question's crowd number. Nothing when it didn't move or calls are closed.
 * The arrow is decoration; the words carry the direction, and the colour follows the side it moved toward.
 */
export function DayMove({ n, open, t }: { n: number; open: boolean; t: DayStrings }) {
  const text = open ? dayText(n, t) : null;
  if (!text) return null;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular ${n > 0 ? "text-side-a-text" : "text-side-b-text"}`}>
      <span aria-hidden="true">{n > 0 ? "▲" : "▼"}</span>
      {text}
    </span>
  );
}

/** "Numbers as of Dec 19, 10:04 a.m. ET": when this page last read the crowd. */
export function NumbersAsOf({ label }: { label: string }) {
  return <p className="m-0 text-caption text-ink-2 tabular">{label}</p>;
}
