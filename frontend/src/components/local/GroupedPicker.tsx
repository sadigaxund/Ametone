// Local stand-in until my-you-eye ships GroupedPicker.
// Upstream: sadigaxund/my-you-eye#120, #129, #133
// my-you-eye Combobox `groups` (2026.11.6) draws a bare search row and a filled, ringed selected option; this keeps the
// approved look (boxed search, plain rows with a trailing check). Per-option `remove` and `PickerField` cover Select's
// missing row actions and field trigger. (#133: list look; #129: row actions, field trigger.)
import { forwardRef, useMemo, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Check, ChevronDown, Search, Trash2 } from "lucide-react";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, cn } from "my-you-eye";

export interface PickerOption {
  value: string;
  label: string;
  /** A remove button at the row's end (shown on hover or focus; always on touch screens). */
  remove?: { label: string; onRemove: () => void };
}

export interface PickerGroup {
  /** Shown above the group; a collapsible group shows it as its fold row. */
  label?: string;
  options: PickerOption[];
  /** Folded behind one row (with its count) until opened or until a search matches inside it. */
  collapsible?: boolean;
}

interface Props {
  groups: PickerGroup[];
  value: string;
  onValueChange: (value: string) => void;
  /** The element that opens the picker (rendered as the popover trigger, asChild). */
  children: ReactNode;
  searchPlaceholder?: string;
  searchLabel?: string;
  align?: "start" | "center" | "end";
}

const row =
  "flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-ui-sm px-3 py-1.5 text-left text-sm outline-none " +
  "hover:bg-secondary hover:text-secondary-fg focus-visible:bg-secondary focus-visible:text-secondary-fg";

/**
 * A searchable list of options in groups, opened from any trigger. Equal 12 px insets; the selected option's check
 * sits in a trailing slot. A collapsible group stays one row ("Custom Tags 23") until opened; searching opens it.
 * The list grows to 26rem (or 55% of the screen) before it scrolls, so the folded list never scrolls.
 */
export function GroupedPicker({ groups, value, onValueChange, children, searchPlaceholder = "Search…", searchLabel = "Search", align = "start" }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [unfolded, setUnfolded] = useState<Record<number, boolean>>({});
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => groups.map((g) => ({ ...g, options: q ? g.options.filter((o) => o.label.toLowerCase().includes(q)) : g.options })),
    [groups, q],
  );
  const first = shown.flatMap((g) => g.options)[0];

  const pick = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-1 p-1">
        <div className="p-1">
          <Input
            size="sm"
            type="search"
            autoFocus
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            leading={<Search aria-hidden className="size-4" />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && first) {
                e.preventDefault();
                pick(first.value);
              }
            }}
          />
        </div>
        <div role="listbox" aria-label={`${searchLabel} options`} className="flex max-h-[min(26rem,55dvh)] flex-col overflow-y-auto overscroll-contain">
          {shown.map((g, gi) => {
            if (g.options.length === 0) return null;
            const folded = !!g.collapsible && !q && !unfolded[gi];
            return (
              <div
                key={g.label ?? gi}
                role="group"
                aria-label={g.label}
                className={cn(shown.slice(0, gi).some((p) => p.options.length) && "mt-1 border-t border-border-subtle pt-1")}
              >
                {g.collapsible && !q ? (
                  <button
                    type="button"
                    className={row}
                    aria-expanded={!folded}
                    onClick={() => setUnfolded((u) => ({ ...u, [gi]: !u[gi] }))}
                  >
                    <span className="min-w-0 flex-1 truncate">{g.label}</span>
                    <span className="text-xs text-muted tabular-nums">{g.options.length}</span>
                    <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted", !folded && "rotate-180")} />
                  </button>
                ) : (
                  g.label && <div className="px-3 pb-1 pt-1.5 text-xs font-medium text-muted">{g.label}</div>
                )}
                {!folded &&
                  g.options.map((o) => {
                    const option = (
                      <button
                        key={o.value}
                        type="button"
                        role="option"
                        aria-selected={o.value === value}
                        className={row}
                        onClick={() => pick(o.value)}
                      >
                        <span className="min-w-0 flex-1 truncate">{o.label}</span>
                        <span className="flex size-4 shrink-0 items-center justify-center">
                          {o.value === value && <Check aria-hidden className="size-4 text-primary" />}
                        </span>
                      </button>
                    );
                    if (!o.remove) return option;
                    const { label, onRemove } = o.remove;
                    return (
                      <div key={o.value} className="group/opt flex min-w-0 items-center">
                        {option}
                        <Button
                          type="button" variant="ghost" size="icon-sm" aria-label={label}
                          className="shrink-0 opacity-0 group-hover/opt:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                          onClick={() => { setOpen(false); onRemove(); }}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </div>
                    );
                  })}
              </div>
            );
          })}
          {shown.every((g) => g.options.length === 0) && <p className="m-0 px-3 py-2 text-sm text-muted">No match.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * A field-look trigger for the picker (the library Select's closed look: input surface, border, small triangle), so
 * a picker sits among Selects without looking like a button. Pass it as the picker's child.
 */
export const PickerField = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { size?: "sm" | "md" }>(
  function PickerField({ size = "sm", className, children, ...props }, ref) {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          "flex w-full min-w-0 cursor-pointer items-center justify-between rounded-ui border border-border bg-bg px-3 text-left ring-offset-bg",
          "focus-visible:outline-none focus-visible:ring-[length:var(--focus-ring-width)] focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "h-8 text-xs" : "h-10 text-sm",
          className,
        )}
        {...props}
      >
        <span className="flex min-w-0 flex-1 items-center">{children}</span>
        <span aria-hidden className="ml-2 flex size-4 shrink-0 items-center justify-center opacity-50">
          <svg viewBox="0 0 8 8" className="size-3 fill-current"><path d="M0 2l4 4 4-4" /></svg>
        </span>
      </button>
    );
  },
);
