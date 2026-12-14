import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "my-you-eye";
import type { Option } from "./options";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  /** Accessible name of the trigger. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** Compact single-choice select over `{value,label}` options. */
export function OptionSelect({ value, onChange, options, label, disabled, className }: Props) {
  // With hints (owner 2026-12-11, Users role menu A): the list is as wide as its longest hint, opens from the
  // trigger's right edge so it stays on screen, and a hint that still does not fit wraps, never "…".
  const hinted = options.some((o) => o.hint);
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      {/* fitOptions: as wide as the longest option, whatever is picked. */}
      <SelectTrigger size="sm" aria-label={label} className={className} fitOptions={options.map((o) => o.label)}>
        <SelectValue>{options.find((o) => o.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent width={hinted ? "content" : "trigger"} align={hinted ? "end" : undefined}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.hint ? (
              <span className="flex min-w-0 flex-col">
                <span>{o.label}</span>
                <span className="whitespace-normal text-xs text-muted">{o.hint}</span>
              </span>
            ) : (
              o.label
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
