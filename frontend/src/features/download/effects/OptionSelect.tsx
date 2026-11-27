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
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={toItem(o.value)}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
