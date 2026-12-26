import { useEffect, type ReactNode } from "react";
import { EllipsisVertical, SquareCheckBig, X } from "lucide-react";
import { Button, DropdownMenuItem, DropdownMenuSeparator, Tooltip } from "my-you-eye";
import { MenuButton, type SheetModel } from "../MenuSheet";
import { rarestFirst } from "../trackSheet";
import { clearSelection, selectAll, useSelection } from "@/stores/selection";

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
      if (e.key !== "Escape" || !e.isTrusted || document.querySelector('[role="menu"], [role="dialog"], [role="alertdialog"]')) return;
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
  disabled?: boolean;
  /** On the phone's sheet: shorter words, a big button, how rare it is (trackMenuModel.tsx). */
  short?: string;
  big?: boolean;
  rank?: number;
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
  const sheet = (): SheetModel => {
    const list = actions.filter((a): a is BarAction => !!a && a !== "-");
    return {
      title: `${k} Selected`, sub: what[0]!.toUpperCase() + what.slice(1), icon: <SquareCheckBig aria-hidden />,
      big: list.filter((a) => a.big).sort(rarestFirst),
      rest: [...list.filter((a) => !a.big && !a.destructive), { label: "Select All", icon: <SquareCheckBig aria-hidden />, rank: 80, disabled: all, onSelect: selectAll }].sort(rarestFirst),
      danger: list.find((a) => a.destructive) ?? (what === "tracks" ? null : undefined),
    };
  };
  const items = tidy([!all && { label: "Select All", icon: <SquareCheckBig aria-hidden />, onSelect: selectAll }, ...actions.filter((a) => !a || a === "-" || !a.disabled)]);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2" role="toolbar" aria-label={`Selected ${what}`}>
      <Tooltip content="Clear Selection">
        <Button variant="ghost" size="icon-sm" aria-label="Clear Selection" onClick={endSelection}><X aria-hidden /></Button>
      </Tooltip>
      <span className="min-w-0 flex-1 truncate font-semibold" aria-live="polite">{k} Selected</span>
      <MenuButton sheet={sheet} trigger={<Button variant="secondary" size="sm" disabled={items.length === 0}>Actions <EllipsisVertical aria-hidden /></Button>}>
        {items.map((a, i) => a === "-"
          ? <DropdownMenuSeparator key={`sep${i}`} />
          : <DropdownMenuItem key={a.label} destructive={a.destructive} onSelect={a.onSelect}>{a.icon} {a.label}</DropdownMenuItem>)}
      </MenuButton>
    </div>
  );
}
