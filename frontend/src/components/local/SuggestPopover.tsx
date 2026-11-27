// Local stand-in until my-you-eye ships TagInput/AutocompleteInput. Upstream: sadigaxund/my-you-eye#55, sadigaxund/my-you-eye#56
// Listbox dropdown (library Popover, anchored to the field) shared by both inputs.
import { useEffect, useRef, type ReactNode } from "react";
import { PopoverAnchor } from "@radix-ui/react-popover";
import { Popover, PopoverContent, cn } from "my-you-eye";

export interface SuggestPopoverProps {
  open: boolean;
  items: string[];
  activeIndex: number;
  listId: string;
  onPick: (item: string) => void;
  onHover: (index: number) => void;
  /** Esc / outside press while open. The popover handles Esc itself, so inputs must not rely on their own keydown. */
  onDismiss?: () => void;
  /** The field element the popover anchors to (must forward a ref). */
  children: ReactNode;
}

export const optionId = (listId: string, i: number) => `${listId}-opt-${i}`;

export function SuggestPopover({ open, items, activeIndex, listId, onPick, onHover, onDismiss, children }: SuggestPopoverProps) {
  const anchorWrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeIndex >= 0) document.getElementById(optionId(listId, activeIndex))?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listId]);

  return (
    <Popover open={open} onOpenChange={(o) => !o && onDismiss?.()}>
      <PopoverAnchor asChild>
        <div ref={anchorWrap} className="min-w-0">
          {children}
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        role="presentation"
        className="max-h-60 w-[var(--radix-popover-trigger-width)] overflow-auto p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (anchorWrap.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <ul id={listId} role="listbox" className="m-0 list-none p-0">
          {items.map((item, i) => (
            <li
              key={item}
              id={optionId(listId, i)}
              role="option"
              aria-selected={i === activeIndex}
              title={item}
              // mousedown (not click) so the input keeps focus and never blurs.
              onMouseDown={(e) => {
                e.preventDefault();
                onPick(item);
              }}
              onMouseEnter={() => onHover(i)}
              className={cn(
                "min-w-0 cursor-pointer truncate rounded-ui-sm px-2 py-1.5 text-sm text-fg",
                i === activeIndex && "bg-surface-active",
              )}
            >
              {item}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
