import { useCallback, useEffect, useRef, useState } from "react";

const LOCK = 6; // px before a press is a drag
const CLOSE = 96; // px (or a quick flick) that close the sheet, as in the library's Drawer
const FLICK = { distance: 24, speed: 0.6 };

/**
 * Drag a bottom sheet down by its content, rows and buttons included; put the returned ref on the (scrolling) content.
 * The library's Drawer has `dragArea="content"`, but a drag that starts on a button does nothing there, and a menu is
 * all buttons. Upstream: sadigaxund/my-you-eye#197. The sheet is moved the library's way (`--sheet-dy`), so its closing
 * animation goes on from the finger. Content that is scrolled down scrolls back up first.
 */
export function useDragToClose(close: () => void) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const done = useRef(close);
  useEffect(() => { done.current = close; });
  useEffect(() => {
    const sheet = node?.closest<HTMLElement>("[role='dialog']");
    if (!node || !sheet) return;
    let s: { id: number; x: number; y: number; t: number; locked: boolean } | null = null;
    const move = (dy: number) => sheet.style.setProperty("--sheet-dy", `${Math.max(0, dy)}px`);
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      if (e.button > 0 || node.scrollTop > 0 || t.closest("input, textarea")) return;
      s = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), locked: false };
    };
    const drag = (e: PointerEvent) => {
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.locked) {
        if (Math.hypot(dx, dy) < LOCK) return;
        if (dy <= Math.abs(dx) * 1.2) { s = null; return; } // sideways or up: a scroll or a press
        s.locked = true;
        node.setPointerCapture(e.pointerId); // and so the button under the finger gets no click
        sheet.style.transition = "none";
      }
      move(dy);
    };
    const end = (e: PointerEvent) => {
      const g = s;
      if (!g || g.id !== e.pointerId) return;
      s = null;
      if (!g.locked) return;
      const dy = e.clientY - g.y;
      const quick = dy > FLICK.distance && dy / Math.max(performance.now() - g.t, 1) > FLICK.speed;
      sheet.style.transition = "";
      // From the last rows there is less screen left to drag over than CLOSE: half of it is enough then.
      const far = Math.max(FLICK.distance, Math.min(CLOSE, (window.innerHeight - g.y) / 2));
      if (e.type === "pointerup" && (dy > far || quick)) return done.current();
      sheet.style.transition = "transform var(--duration-normal) var(--ease-out)";
      move(0);
      sheet.addEventListener("transitionend", () => { sheet.style.transition = ""; }, { once: true });
    };
    const hold = (e: TouchEvent) => { if (s?.locked && e.cancelable) e.preventDefault(); }; // no scroll while dragging
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", drag);
    node.addEventListener("pointerup", end);
    node.addEventListener("pointercancel", end);
    node.addEventListener("touchmove", hold, { passive: false });
    return () => {
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("pointermove", drag);
      node.removeEventListener("pointerup", end);
      node.removeEventListener("pointercancel", end);
      node.removeEventListener("touchmove", hold);
    };
  }, [node]);
  return useCallback((el: HTMLElement | null) => setNode(el), []);
}
