"use client";

import NumberFlow from "@number-flow/react";
import { intlLocale, type Locale } from "@/i18n/config";

/**
 * A percent whose digits roll to the new value instead of snapping (NumberFlow, vetted tools 2026-12-19). Used where a
 * number changes under the person's hand, such as the "how sure" slider. It formats exactly like `formatPercent`
 * ("62%", « 62 % »), holds its width with tabular digits, and NumberFlow skips the roll under reduced motion.
 * Screen readers get the plain value, not the animation.
 */
export function FlowPercent({ value, locale }: { value: number; locale: Locale }) {
  return <NumberFlow value={value / 100} locales={intlLocale[locale]} format={{ style: "percent", maximumFractionDigits: 0 }} className="tabular" />;
}
