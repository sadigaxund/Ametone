// One row's part in selecting several (mock S1, owner 2026-12-08), shared by every track list. Select is the first
// item of the row's menu (right-click, long press, ⋮; owner 2026-12-10); Ctrl-click or Shift-click on a computer.
// While selecting, a tap toggles the row, and a long press then picks a range by dragging.
import { useRef, type MouseEvent, type PointerEvent } from "react";
import { selectRange, toggleSelected, useIsSelected, useSelecting, useSelection, type Pickable, type SelectionContext } from "@/stores/selection";
import { useLongPress } from "../useLongPress";
import { PICK_INDEX, PICK_KIND, startDragPick } from "./dragPick";

/**
 * `onMenu`: opens the row's own ⋮ menu (controlled), by a right-click with a mouse and by a long press. A row without
 * a ⋮ wraps itself in `RowContextMenu` instead, which does both itself. Spread `rowProps` on the row's outer element;
 * it must not be selectable text.
 */
export function useRowSelect(item: Pickable, index: number, ctx: SelectionContext, onMenu?: () => void) {
  const selecting = useSelecting(ctx.kind);
  const selected = useIsSelected(item.id, ctx.kind);
  const pick = () => toggleSelected(item, index, ctx);
  const lastPointer = useRef("mouse");
  const hold = useLongPress(() => {
    if (!selecting) { onMenu?.(); return; }
    pick();
    if (useSelection.getState().items.some((t) => t.id === item.id)) startDragPick(index, ctx);
  }, !!onMenu || selecting);
  const keys = (e: MouseEvent) => {
    if (!(e.shiftKey || e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey) selectRange(index, ctx);
    else pick();
  };
  const rowProps = {
    [PICK_INDEX]: index,
    [PICK_KIND]: ctx.kind,
    "aria-selected": selecting ? selected : undefined,
    onContextMenu: (e: MouseEvent) => {
      if (!onMenu && lastPointer.current !== "touch") return;
      e.preventDefault();
      if (onMenu && lastPointer.current !== "touch" && !selecting) onMenu();
    },
    onPointerDown: (e: PointerEvent) => { lastPointer.current = e.pointerType; hold.onPointerDown(e); },
    onPointerMove: hold.onPointerMove,
    onPointerUp: hold.onPointerUp,
    onPointerCancel: hold.onPointerCancel,
    onClickCapture: (e: MouseEvent) => { hold.onClickCapture(e); if (!e.isPropagationStopped()) keys(e); },
  };
  return { selecting, selected, pick, rowProps };
}
