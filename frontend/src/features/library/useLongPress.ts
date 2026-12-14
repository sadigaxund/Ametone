import { useRef, type PointerEvent, type MouseEvent } from "react";

const HOLD_MS = 500;
const SLOP_PX = 10;

/**
 * Press-and-hold on touch (iOS Safari has no `contextmenu` on long press; Android does, and both just open).
 * Spread the handlers on the element; the click that follows a long press is swallowed.
 */
export function useLongPress(onLongPress: () => void, enabled = true) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    clearTimeout(timer.current);
    origin.current = null;
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      fired.current = false;
      if (!enabled || e.pointerType !== "touch") return;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        fired.current = true;
        origin.current = null;
        onLongPress();
      }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      const o = origin.current;
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > SLOP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture: (e: MouseEvent) => {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
