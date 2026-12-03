import { useState } from "react";
import { Button, Input } from "my-you-eye";
import { formatTime, parseTimeInput } from "../format";

interface Props {
  label: string;
  value: number;
  onCommit: (seconds: number) => void;
}

/** A trim handle's time under it: shows the time, turns into a field when clicked (Enter or leaving commits). */
export function HandleTime({ label, value, onCommit }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null)
    return (
      <Button size="xs" variant="ghost-soft" className="font-mono tabular-nums" aria-label={`${label}: ${formatTime(value)}. Click to type a time`} onClick={() => setDraft(formatTime(value))}>
        {formatTime(value)}
      </Button>
    );
  const commit = () => {
    const secs = parseTimeInput(draft.trim());
    setDraft(null);
    if (secs !== null) onCommit(secs);
  };
  return (
    <Input
      size="sm"
      autoFocus
      aria-label={label}
      inputMode="numeric"
      autoComplete="off"
      className="w-20 font-mono tabular-nums"
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
    />
  );
}
