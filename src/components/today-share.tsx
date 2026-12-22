"use client";

import { useState, useSyncExternalStore } from "react";
import { readAllCalls, subscribeCalls } from "@/lib/calls-store";
import { squares } from "@/lib/today-share";

type Strings = { title: string; text: string; button: string; copied: string; help: string };
type Props = {
  /** Today's five in order, with Canada's chance of yes (null before a question has a crowd). */
  questions: readonly { slug: string; crowd: number | null }[];
  /** "Dec 19" / « 19 déc. » */
  date: string;
  /** The Today page address, with no tracking. */
  url: string;
  t: Strings;
};

/**
 * Once all five are called: a Wordle-style line to share ("🟩🟩🟪🟩🟩 I sided with Canada on 4 of 5").
 * It shows which side you took, never what you called, and nothing in it has any value.
 */
export function TodayShare({ questions, date, url, t }: Props) {
  const key = questions.map((q) => q.slug).join(",");
  const calls = useSyncExternalStore(subscribeCalls, () => JSON.stringify(readAllCalls(key.split(","))), () => "{}");
  const [copied, setCopied] = useState(false);
  const mine = JSON.parse(calls) as Record<string, number>;
  if (questions.some((q) => mine[q.slug] === undefined)) return null;

  const { grid, withCanada } = squares(questions.map((q) => ({ you: mine[q.slug] ?? 50, crowd: q.crowd })));
  const text = `${t.title.replace("{date}", date)}\n${grid}\n${t.text.replace("{n}", String(withCanada)).replace("{total}", String(questions.length))}`;

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text, url });
        return;
      } catch {
        /* closed or refused: fall back to copying */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
    } catch {
      /* clipboard blocked: the line stays on screen to copy by hand */
    }
  };

  return (
    <section className="grid gap-3 rounded-card border border-line bg-surface shadow-card p-4 sm:p-5" aria-label={t.button}>
      <p className="m-0 whitespace-pre-line text-body font-semibold tabular">{text}</p>
      <p className="m-0 text-caption text-ink-2">{t.help}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={share} className="press inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-body font-semibold text-paper hover:opacity-90">
          {t.button}
        </button>
        <span role="status" className="text-body-sm text-ink-2">
          {copied ? t.copied : ""}
        </span>
      </div>
    </section>
  );
}
