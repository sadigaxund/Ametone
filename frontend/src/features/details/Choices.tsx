// The small lists over the details window: what saving does, a detail's other answers, the matches, a tag's name.
import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "my-you-eye";
import type { FillMode } from "@/api";

export const Two = ({ a, b, strong }: { a: ReactNode; b: ReactNode; strong?: boolean }) => (
  <span className="flex min-w-0 flex-1 flex-col text-start">
    <span className={`truncate text-sm ${strong ? "font-semibold" : "font-medium"}`}>{a}</span>
    <span className="truncate text-xs font-normal text-muted">{b}</span>
  </span>
);

export interface Option {
  key: string;
  a: string;
  b: string;
  on: boolean;
  onSelect: () => void;
}

/** A list of answers, the picked one ticked. */
export function OptionList({ options, trigger, label, align = "end" }: { options: Option[]; trigger: ReactNode; label: string; align?: "start" | "end" }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} aria-label={label} className="max-h-[min(22rem,50dvh)] w-64 overflow-y-auto">
        {options.map((o) => (
          <DropdownMenuItem key={o.key} className="gap-3" onSelect={o.onSelect} aria-current={o.on || undefined}>
            <Two a={o.a} b={o.b} />
            <Check aria-hidden className={`size-4 shrink-0 text-primary ${o.on ? "" : "invisible"}`} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const MODES: [FillMode, string, string][] = [
  ["fill", "Fill Empty", "What you have stays"], ["add", "Fill and Add", "Lists also get new values"], ["replace", "Replace", "The sources win"],
];

/** What saving does with the ticked details. */
export function ModeList({ mode, onChange, disabled }: { mode: FillMode; onChange: (m: FillMode) => void; disabled?: boolean }) {
  return (
    <OptionList
      label="What Saving Does" options={MODES.map(([k, a, b]) => ({ key: k, a, b, on: k === mode, onSelect: () => onChange(k) }))}
      trigger={<Button type="button" variant="ghost" size="sm" disabled={disabled} className="-mr-1 ml-auto shrink-0">{MODES.find(([k]) => k === mode)![1]} <ChevronDown aria-hidden /></Button>}
    />
  );
}
