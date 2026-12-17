import { useEffect, type ReactNode } from "react";
import { EllipsisVertical, SquareCheckBig, X } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip } from "my-you-eye";
import { clearSelection, selectAll, useSelection } from "@/stores/selection";

// Built from Buttons until the library has a selection bar. Upstream: sadigaxund/my-you-eye#175

/** × and Esc: the selection ends and the focus goes to the first row that was picked, in the list. */
export function endSelection() {
  const row = document.querySelector<HTMLElement>('[aria-selected="true"] [data-row-main]');
  clearSelection();
  requestAnimationFrame(() => row?.isConnected && row.focus());
}

/** Esc ends the selection, as × does; while a menu or dialog is open, Esc closes only that (heard first, in capture). */
export function useEscClears() {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="menu"], [role="dialog"], [role="alertdialog"]')) return;
      endSelection();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, []);
}

/** One action of the bar's menu. */
export interface BarAction {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
}

/** Falsy entries are left out; "-" is a divider (two in a row, or one at an end, are dropped). */
export type BarEntry = BarAction | "-" | false | null | undefined;

function tidy(entries: BarEntry[]): (BarAction | "-")[] {
  const out: (BarAction | "-")[] = [];
  for (const e of entries) {
    if (!e) continue;
    if (e === "-" && (out.length === 0 || out[out.length - 1] === "-")) continue;
    out.push(e);
  }
  while (out[out.length - 1] === "-") out.pop();
  return out;
}

/** The selection bar: ×, the count, and an Actions menu that starts with Select All while some are left out. Esc ends the
 *  selection. */
export function ActionsBar({ what, actions }: { what: string; actions: BarEntry[] }) {
  useEscClears();
  const k = useSelection((s) => s.items.length);
  const all = useSelection((s) => (s.ctx?.list.length ?? 0) <= s.items.length);
  const items = tidy([!all && { label: "Select All", icon: <SquareCheckBig aria-hidden />, onSelect: selectAll }, ...actions]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label={`Selected ${what}`}>
      <Tooltip content="Clear Selection">
        <Button variant="ghost" size="icon-sm" aria-label="Clear Selection" onClick={endSelection}><X aria-hidden /></Button>
      </Tooltip>
      <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">{k} Selected</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm" disabled={items.length === 0}>Actions <EllipsisVertical aria-hidden /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {items.map((a, i) => a === "-"
            ? <DropdownMenuSeparator key={`sep${i}`} />
            : <DropdownMenuItem key={a.label} destructive={a.destructive} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
