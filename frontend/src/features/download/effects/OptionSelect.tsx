import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "my-you-eye";
import { Widest } from "@/app/Widest";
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
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="sm" aria-label={label} className={className}>
        {/* As wide as the longest option, whatever is picked. */}
        <SelectValue>
          <Widest labels={options.map((o) => o.label)}>{options.find((o) => o.value === value)?.label}</Widest>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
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
