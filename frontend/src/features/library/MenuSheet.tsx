import { cloneElement, useEffect, type ReactElement, type ReactNode } from "react";
import { create } from "zustand";
import { Trash2 } from "lucide-react";
import { Button, Drawer, DrawerContent, DrawerHeader, DrawerTitle, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, Image, Tooltip } from "my-you-eye";
import { useBackToClose } from "@/util/useBackToClose";
import { useMediaQuery } from "@/util/useMediaQuery";
import type { MenuAction } from "./trackMenuModel";

export interface SheetModel {
  title: string;
  sub?: string;
  cover?: string | null;
  round?: boolean;
  /** In the picture's place without one. */
  icon: ReactNode;
  /** The buttons at the bottom, under the thumb: four at most. */
  big: MenuAction[];
  /** The boxes above them, the rarest first. */
  rest: MenuAction[];
  /** The red button at the top right: null keeps its place, greyed; undefined for a menu that never has one. */
  danger?: MenuAction | null;
  /** Said above the boxes (a file that is not found). */
  note?: ReactNode;
}

const useSheet = create<{ open: boolean; n: number; s: SheetModel | null; from: HTMLElement | null }>(() => ({ open: false, n: 0, s: null, from: null }));
/** The press that opens a sheet counts as one beside the last sheet, while that still slides away: it closes nothing. */
let opening = false;
export function openMenuSheet(s: SheetModel) {
  opening = true;
  setTimeout(() => { opening = false; });
  useSheet.setState((was) => ({ open: true, n: was.n + 1, s, from: document.activeElement instanceof HTMLElement ? document.activeElement : null }));
}
const close = () => useSheet.setState({ open: false });
/** For an action that opens another sheet: once this one has slid away. */
export const afterSheet = (fn: () => void) => () => void setTimeout(fn, 200);

/** Phones get the sheet, everything wider a list at the button. */
export const useSheetMenus = () => useMediaQuery("(max-width: 40rem)");

/** Every menu on a phone (LIB-73): name and red button on top, the rare actions as boxes, the frequent ones at the thumb. An
 *  action, Back or a drag down closes it. */
export function MenuSheet() {
  const { open, n, s } = useSheet();
  useBackToClose(open, close);
  const act = (a: MenuAction) => () => { close(); a.onSelect(); };
  return (
    // A new one each time: opened again while it slides away, its dark layer would lie over it.
    <Drawer key={n} open={open} onOpenChange={(o) => { if (!o && !opening) close(); }}>
      <DrawerContent
        side="bottom" dragArea="content" size="auto" showClose={false} aria-describedby={undefined}
        // Back to the button it was opened from (it has no trigger of its own).
        onCloseAutoFocus={(e) => {
          const from = useSheet.getState().from;
          if (from?.isConnected) {
            e.preventDefault();
            from.focus();
          }
        }}
      >
        {s && (
          <>
            <DrawerHeader divider={false}>
              <div className="flex min-w-0 items-center gap-3">
                <Image src={s.cover ?? ""} alt="" aspect="square" radius={s.round ? "full" : "md"} fallback={<span aria-hidden className="grid size-full place-items-center [&>svg]:size-5">{s.icon}</span>} className="size-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <DrawerTitle className="truncate">{s.title}</DrawerTitle>
                  {s.sub && <p className="m-0 truncate text-sm text-muted">{s.sub}</p>}
                </div>
                {s.danger !== undefined && (
                  <Button type="button" variant="ghost-danger" size="icon" className="size-10 shrink-0" aria-label={s.danger?.label ?? "Delete"} disabled={!s.danger || s.danger.disabled} onClick={s.danger ? act(s.danger) : undefined}>
                    {s.danger?.icon ?? <Trash2 aria-hidden />}
                  </Button>
                )}
              </div>
            </DrawerHeader>
            <div className="flex max-h-[65dvh] min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4">
              {s.note}
              {s.rest.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {s.rest.map((a, i) => (
                    <div key={a.label} className={`min-w-0 rounded-ui border border-border ${i === 0 && s.rest.length % 2 ? "col-span-2" : ""}`}>
                      <Button type="button" variant="ghost" aria-label={a.short ? a.label : undefined} className="h-auto min-h-12 w-full justify-start gap-2.5 whitespace-normal px-3 text-left" disabled={a.disabled} onClick={act(a)}>
                        {a.icon}
                        {a.under ? (
                          <span className="min-w-0 leading-tight">
                            <span className="block truncate">{a.short ?? a.label}</span>
                            <span className="block truncate text-xs text-muted">{a.under}</span>
                          </span>
                        ) : <span className="min-w-0 break-words">{a.short ?? a.label}</span>}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              {s.big.length > 0 && (
                <div className="flex gap-2">
                  {s.big.map((a) => (
                    <Button key={a.label} type="button" aria-label={a.label} disabled={a.disabled} variant="secondary" className="h-auto min-w-0 flex-1 flex-col gap-1 px-1 py-3 text-xs" onClick={act(a)}>
                      {a.icon}
                      <span className="max-w-full truncate">{a.short ?? a.label}</span>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}

interface MenuButtonProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Read when the sheet opens. */
  sheet: () => SheetModel;
  /** The button, or a point the list opens from. */
  trigger: ReactElement<{ onClick?: () => void; "aria-haspopup"?: "dialog" }>;
  tip?: string;
  align?: "start" | "center" | "end";
  label?: string;
  /** The list a computer shows. */
  children: ReactNode;
}

/** A menu's button: the sheet on a phone, a list elsewhere. `open` opens it from outside (a long press, a right-click). */
export function MenuButton({ open, onOpenChange, sheet, trigger, tip, align = "end", label, children }: MenuButtonProps) {
  const phone = useSheetMenus();
  useEffect(() => {
    if (!phone || !open) return;
    openMenuSheet(sheet());
    onOpenChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone, open]);
  if (phone) {
    const button = cloneElement(trigger, { onClick: () => openMenuSheet(sheet()), "aria-haspopup": "dialog" });
    return tip ? <Tooltip content={tip}>{button}</Tooltip> : button;
  }
  const anchor = <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>;
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      {tip ? <Tooltip content={tip}>{anchor}</Tooltip> : anchor}
      <DropdownMenuContent align={align} aria-label={label}>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
