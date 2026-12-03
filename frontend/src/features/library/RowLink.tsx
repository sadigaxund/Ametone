import type { KeyboardEvent, ReactNode, SyntheticEvent } from "react";

/**
 * A sidebar row that opens something and drags as a whole (SortableList `dragFrom="row"`). The list ignores presses
 * that start on a button inside a row, and MediaRow with `onSelect` makes its main area a button, so the row's
 * MediaRow stays static and this wrapper is the link (keyboard: Enter or Space). Workaround until my-you-eye lets a
 * row drag from its own main button (.dev/port/my-you-eye-notes.md).
 */
export function RowLink({ label, active, onOpen, children }: { label: string; active: boolean; onOpen: () => void; children: ReactNode }) {
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    onOpen();
  };
  return (
    <div
      role="link"
      tabIndex={0}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onOpen}
      onKeyDown={key}
      className="min-w-0 cursor-pointer select-none rounded-ui [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-ring"
    >
      {children}
    </div>
  );
}

/** Wrap a row's own buttons (⋮ menu, handle) so their clicks, and their menus' clicks, never open the row. */
export const stopRow = (e: SyntheticEvent) => e.stopPropagation();
