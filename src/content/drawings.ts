/**
 * Drawings of their own for single questions (public/art/q), so a topic page can picture several stories without
 * repeating its topic artwork (zack, 2026-12-23). Drawn for CANsensus in PRISM's colours on the navy ground of the
 * topic art: no licence or credit needed, and no logos, brands, flags, crests or real people. A drawing shows the
 * subject, never a hint at the answer (no rising or falling lines, no arrows, no thumbs).
 */
export const drawings: Readonly<Record<string, string>> = {
  "merchandise-trade-deficit-nov-2026": "trade",
  "health-care-employment-dec-2026": "health",
  "public-admin-employment-dec-2026": "gov",
  "nb-unemployment-dec-2026": "coast",
  "prof-sci-tech-employment-dec-2026": "jobs",
  "fed-hold-jan-2027": "dial",
  "boc-hold-jan-2027": "bank",
  "energy-exports-dec-2026": "energy",
  "stellantis-brampton-sale-2027": "factory",
};

/** The question's own drawing, if it has one. */
export function drawingFor(slug: string): string | undefined {
  return drawings[slug];
}
