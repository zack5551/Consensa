/**
 * Short card headlines (zack, 2026-12-23: the live questions read like legal text). A headline is the question in
 * fewer words, for cards and lists; the exact question stays on its own page, one tap away, and decides the answer.
 *
 * A headline only shows when it passes every check here, in both languages; if either language fails, both fall back
 * to the exact question, so EN and FR never show a different framing (AEGIS). The rules (LEX and AEGIS, 2026-12-23):
 * - At most HEADLINE_MAX characters (60 EN, 72 FR) after trimming, plain text, one line, ending in a question mark.
 * - Every number, amount, percent, date and year in it also appears in the exact question (same language).
 * - Every capitalized name in it also appears in the exact question: nothing new, no widening of the place.
 * - No word that leans toward an answer or hypes it (`headlineTipWords` in the safety lexicon), and the same safety
 *   screen as the question itself.
 * The meaning check (same subject, threshold direction, place and deadline) runs in the engine's checker for drafted
 * headlines; hand-written ones in `src/content/editorial.ts` are checked by an editor and zack's merge.
 */
import lexicon from "@/engine/safety/lexicon.json";
import { foldForMatch, scan } from "@/engine/safety/safety";

/**
 * Longest headline, in characters after trimming: 60 in English (AEGIS), and 72 in French, which runs about 20%
 * longer (CLAUDE.md: design at French length first).
 */
export const HEADLINE_MAX = { en: 60, fr: 72 } as const;

type Bilingual = { en: string; fr: string };

const tipWords = new Set(lexicon.headlineTipWords.words);

/** Numbers as plain digits: "6,5" and "6.5" match, "250,000" and "250 000" match "250000", "Jan. 1" gives "1". */
function numbers(text: string): string[] {
  const found = text.normalize("NFC").replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)*/g) ?? [];
  return found.map((n) => (/^\d{1,3}(,\d{3})+$/.test(n) ? n.replace(/,/g, "") : n.replace(",", ".")));
}

/** Words that start a question in either language and are capitalized only for that. */
const openers = new Set(["Will", "Can", "Does", "Do", "Is", "Are", "Did", "Has", "Have", "Le", "La", "Les", "Un", "Une", "Des", "Y", "Est-ce"]);

const bare = (w: string) => w.replace(/^[«“"(]+|[»”"),?:;.!]+$/g, "").replace(/^(?:l|d|qu|j|n|s)[’']/i, "").replace(/[’']s$/, "");

/**
 * Capitalized words that must appear in the question as written, e.g. "Montréal", "Flames", "Cuba", "U.S.". The
 * opening word is capitalized for the sentence, so it only has to appear in the question in any case ("New", "Emploi").
 */
function names(text: string, exact: string): string[] {
  const question = exact.replace(/[‘’]/g, "'");
  const words = text.normalize("NFC").replace(/[‘’]/g, "'").split(/[\s\u00a0\u202f]+/).map(bare);
  const first = words.shift() ?? "";
  const missing = words.filter((w) => /^\p{Lu}/u.test(w) && !question.includes(w));
  if (!openers.has(first) && !question.toLocaleLowerCase().includes(first.toLocaleLowerCase())) missing.unshift(first);
  return missing;
}

/** Why one language's headline can't show next to its exact question, or nothing when it can. */
export function headlineLanguageProblems(headline: string, question: string, max: number = HEADLINE_MAX.en): string[] {
  const h = headline.normalize("NFC").trim();
  const q = question.normalize("NFC");
  const problems: string[] = [];
  if (h.length === 0) problems.push("empty");
  if (h.length > max) problems.push(`longer than ${max} characters`);
  if (!/\?$/.test(h)) problems.push("not a question");
  if (/[\r\n]/.test(h)) problems.push("more than one line");
  if (/https?:|www\.|[@#<>]/i.test(h)) problems.push("a link, handle, tag or markup");
  if (/\p{Extended_Pictographic}/u.test(h)) problems.push("an emoji");
  const qNumbers = new Set(numbers(q));
  for (const n of numbers(h)) if (!qNumbers.has(n)) problems.push(`the number ${n} isn't in the question`);
  for (const name of names(h, q)) problems.push(`the name ${name} isn't in the question`);
  for (const word of foldForMatch(h).split(/[^\p{L}]+/u)) if (tipWords.has(word)) problems.push(`the word “${word}” leans toward an answer`);
  for (const flag of scan(h)) if (flag.severity === "block") problems.push(flag.detail);
  return problems;
}

/** Problems in either language; an empty list means the headline may show. */
export function headlineProblems(headline: Bilingual, question: Bilingual): string[] {
  return [
    ...headlineLanguageProblems(headline.en, question.en).map((p) => `EN: ${p}`),
    ...headlineLanguageProblems(headline.fr, question.fr, HEADLINE_MAX.fr).map((p) => `FR: ${p}`),
  ];
}
