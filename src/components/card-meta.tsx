type Props = {
  /** The topic's name, e.g. "Weather". */
  topic: string;
  /** "Closes Dec. 24", already filled in. */
  closes?: string;
  /** An extra pin after the topic, e.g. "In the news". */
  pin?: string;
  className?: string;
};

/**
 * The one line above every question on a card, list or lead, in the same format everywhere (zack, 2026-12-23):
 * TOPIC · In the news · Closes Dec. 24. The topic is small capitals; the close date reads as plain text.
 */
export function CardMeta({ topic, closes, pin, className = "" }: Props) {
  return (
    <p className={`m-0 text-caption text-ink-2 ${className}`}>
      <span className="font-semibold uppercase tracking-widest">{topic}</span>
      {pin && (
        <>
          <span aria-hidden="true"> · </span>
          <span className="font-semibold uppercase tracking-widest text-canada">{pin}</span>
        </>
      )}
      {closes && (
        <>
          <span aria-hidden="true"> · </span>
          <span>{closes}</span>
        </>
      )}
    </p>
  );
}
