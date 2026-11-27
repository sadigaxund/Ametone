import { useState } from "react";
import { FormField, Input } from "my-you-eye";
import { formatTime, parseTimeInput } from "../format";

interface Props {
  label: string;
  /** Current value in seconds. */
  value: number;
  /** Receives parsed seconds (not yet clamped to the other thumb). */
  onCommit: (seconds: number) => void;
}

/** `ss | mm:ss | h:mm:ss` field: shows the live value, edits as text, commits on blur / Enter. */
export function TimeInput({ label, value, onCommit }: Props) {
  // null while not being edited (avoids fighting the user mid-type).
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const secs = parseTimeInput(draft.trim());
    setDraft(null); // invalid input restores the live value
    if (secs !== null) onCommit(secs);
  };

  return (
    <FormField label={label} className="w-24 min-w-0">
      <Input
        size="sm"
        inputMode="numeric"
        autoComplete="off"
        className="font-mono tabular-nums"
        value={draft ?? formatTime(value)}
        onFocus={(e) => {
          setDraft(formatTime(value));
          e.currentTarget.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
    </FormField>
  );
}
