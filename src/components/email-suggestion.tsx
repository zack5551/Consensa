"use client";

import { useEffect, useState } from "react";
import { fill } from "@/lib/text";

/**
 * "Did you mean name@gmail.com?" under an email field, once the person has left it. A suggestion only: the address
 * stays as typed unless they tap the button. Worked out on this device; nothing is sent anywhere. The checker loads
 * on first use, so it adds nothing to the page's first load (performance budget).
 */
export function EmailSuggestion({ email, show, t, onUse }: { email: string; show: boolean; t: { didYouMean: string; useSuggestion: string }; onUse: (email: string) => void }) {
  const [suggestion, setSuggestion] = useState<string | null>(null);
  useEffect(() => {
    if (!show) return setSuggestion(null);
    let live = true;
    void import("@/lib/email-help").then(({ suggestEmail }) => {
      if (live) setSuggestion(suggestEmail(email));
    });
    return () => {
      live = false;
    };
  }, [email, show]);
  return (
    <p aria-live="polite" className={suggestion ? "m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-body-sm" : "sr-only"}>
      {suggestion && (
        <>
          <span className="font-semibold text-ink">{fill(t.didYouMean, { email: suggestion })}</span>
          <button type="button" onClick={() => onUse(suggestion)} className="min-h-11 rounded-control border border-line px-3 text-body-sm font-semibold hover:bg-sunken press">
            {t.useSuggestion}
          </button>
        </>
      )}
    </p>
  );
}
