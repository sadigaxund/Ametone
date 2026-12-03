import { useState } from "react";
import { Input } from "my-you-eye";
import { formatTime, parseTimeInput } from "../format";

interface Props {
  label: string;
  value: number;
  onCommit: (seconds: number) => void;
}

/**
 * A time that is typed where it stands (mock 4, 2026-12-04): always the same field in the same font, size and place,
 * so nothing moves when it is clicked. Only an underline shows its state: hover, typing, a time that can't be read.
 * Enter or clicking away applies; Escape puts the old value back. Accepts 1:50, 110 (seconds) and 1m50.
 */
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
      className={`inline-flex border-b tabular-nums transition-colors ${bad ? "border-danger" : draft !== null ? "border-primary" : "border-transparent hover:border-border"}`}
    >
      <Input
        variant="bare"
        size="sm"
        aria-label={label}
        aria-invalid={bad || undefined}
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        className="h-7 w-[5.5ch] px-0 text-center"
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
