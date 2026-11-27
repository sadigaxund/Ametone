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

// Radix Select forbids empty item values, so "" travels as a sentinel.
const NONE = "__none__";
const toItem = (v: string) => (v === "" ? NONE : v);
const fromItem = (v: string) => (v === NONE ? "" : v);

/** Compact single-choice select over `{value,label}` options. */
export function OptionSelect({ value, onChange, options, label, disabled, className }: Props) {
  return (
    <Select value={toItem(value)} onValueChange={(v) => onChange(fromItem(v))} disabled={disabled}>
      <SelectTrigger size="sm" aria-label={label} className={className}>
        {options.some((o) => o.hint) ? <SelectValue>{options.find((o) => o.value === value)?.label}</SelectValue> : <SelectValue />}
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={toItem(o.value)}>
            {o.hint ? (
              <span className="flex min-w-0 flex-col">
                <span>{o.label}</span>
                <span className="text-xs text-muted">{o.hint}</span>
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
