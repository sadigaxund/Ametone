import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import type { SortableHandleProps } from "my-you-eye";

const MOUSE_SLOP = 5; // px a mouse moves before a press becomes a drag (a plain click still opens the row)
const HOLD_MS = 400; // touch: hold this long, then move, to drag (a swipe still scrolls the list)
const TOUCH_SLOP = 8;

type Start = { x: number; y: number; id: number; el: HTMLElement; touch: boolean };

/**
 * Whole-row dragging on top of a SortableList item's `handleProps` (whose own pointerdown starts a drag at once and
 * is meant for a small handle). The drag starts after a short mouse move or a touch hold; until then the row is an
 * ordinary click/tap target and the page scrolls as usual. The click that ends a drag is swallowed.
 * Gap: sadigaxund/my-you-eye SortableList has no row-drag mode (see the issue named in PlaylistEntry).
 */
export function useRowDrag(handle: SortableHandleProps) {
  const start = useRef<Start | null>(null);
  const dragging = useRef(false);
  const dragged = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const rowRef = useRef<HTMLDivElement | null>(null);

  // The handle's handlers read `currentTarget`, `clientY`, `pointerId` and `button`; React clears currentTarget
  // after dispatch, so they get a small stand-in event bound to the row.
  const fake = (s: Start, clientY: number) =>
    ({ button: 0, clientX: s.x, clientY, pointerId: s.id, currentTarget: s.el, preventDefault() {} }) as unknown as PointerEvent<HTMLElement>;

  const begin = (s: Start) => {
    dragging.current = true;
    dragged.current = true;
    handle.onPointerDown(fake(s, s.y));
  };
  const reset = () => {
    clearTimeout(timer.current);
    start.current = null;
    dragging.current = false;
  };

  // While a touch drag runs, stop the page from scrolling under it (needs a non-passive listener).
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if (dragging.current) e.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);

  return {
    ref: rowRef,
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest("[data-no-row-drag]")) return; // the row's ⋮ menu
      dragged.current = false;
      const s: Start = { x: e.clientX, y: e.clientY, id: e.pointerId, el: e.currentTarget, touch: e.pointerType !== "mouse" };
      start.current = s;
      if (s.touch) timer.current = setTimeout(() => start.current && begin(start.current), HOLD_MS);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      if (dragging.current) return handle.onPointerMove(fake(s, e.clientY));
      const moved = Math.hypot(e.clientX - s.x, e.clientY - s.y);
      if (s.touch && moved > TOUCH_SLOP) reset(); // a swipe before the hold ends: let the page scroll
      else if (!s.touch && moved > MOUSE_SLOP) {
        begin(s);
        handle.onPointerMove(fake(s, e.clientY));
      }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (s && dragging.current) handle.onPointerUp(fake(s, e.clientY));
      reset();
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (s && dragging.current) handle.onPointerCancel(fake(s, e.clientY));
      reset();
    },
    onLostPointerCapture: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (s && dragging.current) handle.onLostPointerCapture(fake(s, e.clientY));
      reset();
    },
    onClickCapture: (e: MouseEvent) => {
      if (!dragged.current) return;
      dragged.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onContextMenu: (e: MouseEvent) => {
      if (start.current?.touch) e.preventDefault(); // Android opens the context menu on a hold
    },
  };
}
