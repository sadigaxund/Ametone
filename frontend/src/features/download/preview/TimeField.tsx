import { useState } from "react";
import { Input } from "my-you-eye";
import { formatTime, parseTimeInput } from "../format";

interface Props {
  label: string;
  value: number;
  onCommit: (seconds: number) => void;
}

/** A time typed where it stands; only an underline shows hover, typing or an unreadable time. Enter or clicking away
 *  applies, Escape restores. Accepts 1:50, 110 (seconds) and 1m50. */
export function TimeField({ label, value, onCommit }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? formatTime(value);
  const bad = draft !== null && draft.trim() !== "" && parseTimeInput(draft.trim()) === null;
  const commit = () => {
    if (draft === null) return;
    const secs = parseTimeInput(draft.trim());
    setDraft(null);
    if (secs !== null && Math.round(secs) !== Math.round(value)) onCommit(secs);
  };
  return (
    <span
      className={`relative inline-flex h-[1.8125rem] items-center border-b tabular-nums transition-colors ${bad ? "border-danger" : draft !== null ? "border-primary" : "border-transparent hover:border-border"}`}
    >
      {/* The time itself sets the width, so nothing stands beside it; typing never changes it. */}
      <span aria-hidden className="invisible px-px text-xs">{formatTime(value)}</span>
      <Input
        variant="bare"
        size="sm"
        aria-label={label}
        aria-invalid={bad || undefined}
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        className="absolute inset-0 h-7 w-full px-0 text-center"
        value={shown}
        onFocus={(e) => { setDraft(formatTime(value)); e.currentTarget.select(); }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); }
        }}
      />
    </span>
  );
}
