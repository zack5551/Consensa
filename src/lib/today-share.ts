/**
 * The Today's five share line: one square per question, Wordle-style, saying whether your call sided with Canada.
 * Pure so it's unit-tested. Nothing here is a score or worth anything: it's a picture of how you lined up.
 */

/** Same side as Canada, the other side, or no comparison (a toss-up call, or Canada has no number yet). */
export type Square = "with" | "against" | "open";

const EMOJI: Record<Square, string> = { with: "🟩", against: "🟪", open: "⬜" };

/** `you` and `crowd` are chances of yes, 1–99. `crowd` is null before a question has its first five calls. */
export function square(you: number, crowd: number | null): Square {
  if (crowd === null || you === 50 || crowd === 50) return "open";
  return you > 50 === crowd > 50 ? "with" : "against";
}

export function squares(calls: readonly { you: number; crowd: number | null }[]): { grid: string; withCanada: number } {
  const list = calls.map((c) => square(c.you, c.crowd));
  return { grid: list.map((s) => EMOJI[s]).join(""), withCanada: list.filter((s) => s === "with").length };
}
