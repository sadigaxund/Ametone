import { useRef, type PointerEvent as RPointerEvent, type MouseEvent as RMouseEvent } from "react";

const SLOP = 8; // px before a press counts as a drag

/**
 * Swipe a bar off to either side (the phone's island, owner 2026-12-06 and 2026-12-13). It follows the finger; past a
 * third of its width it leaves and `onAway` runs; otherwise it springs back. A quick flick is enough to the right only:
 * to the left the thumb comes from Play / Pause. A press on `[data-no-swipe]` (that button) never starts one, a mostly
 * vertical drag is left alone, and the click that ends a swipe is swallowed (it would open the player).
 */
export function useSwipeAway<T extends HTMLElement>(onAway: () => void) {
  const ref = useRef<T>(null);
  const drag = useRef<{ x: number; y: number; t: number; w: number; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const settle = (el: T, to: "back" | -1 | 1) => {
    el.style.transition = "transform var(--duration-normal) var(--ease-out), opacity var(--duration-normal) var(--ease-out)";
    if (to === "back") {
      el.style.transform = "";
      el.style.opacity = "";
      return;
    }
    el.style.transform = `translateX(${to * (el.getBoundingClientRect().width + 16)}px)`;
    el.style.opacity = "0";
    let done = false;
    const finish = () => { if (!done) { done = true; onAway(); } };
    el.addEventListener("transitionend", finish, { once: true });
    setTimeout(finish, 400); // in case no transition runs (reduced motion)
  };
  return {
    ref,
    onPointerDown(e: RPointerEvent<T>) {
      const el = ref.current;
      if (!el || e.button > 0 || (e.target as Element).closest("[data-no-swipe]")) return;
      const r = el.getBoundingClientRect();
      drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), w: r.width, moved: false };
    },
    onPointerMove(e: RPointerEvent<T>) {
      const d = drag.current, el = ref.current;
      if (!d || !el) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved) {
        if (Math.hypot(dx, dy) < SLOP) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          drag.current = null;
          return;
        }
        d.moved = true;
        el.setPointerCapture(e.pointerId);
        el.style.transition = "none";
      }
      el.style.transform = `translateX(${dx}px)`;
      el.style.opacity = String(1 - Math.min(1, Math.abs(dx) / d.w) * 0.7);
    },
    onPointerUp(e: RPointerEvent<T>) {
      const d = drag.current, el = ref.current;
      drag.current = null;
      if (!d || !el || !d.moved) return;
      swallow.current = true;
      const dx = e.clientX - d.x, speed = dx / Math.max(1, performance.now() - d.t);
      settle(el, dx > d.w / 3 || (dx > 40 && speed > 0.6) ? 1 : dx < -d.w / 3 ? -1 : "back");
    },
    onPointerCancel() {
      const d = drag.current, el = ref.current;
      drag.current = null;
      if (d?.moved && el) settle(el, "back");
    },
    onClickCapture(e: RMouseEvent<T>) {
      if (!swallow.current) return;
      swallow.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
}
