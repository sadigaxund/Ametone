import { useEffect, type RefObject } from "react";

const SLOP = 5;

/**
 * Mouse affordances for a sideways scroller: press-and-drag scrolls it (the click that ends a drag is swallowed, so
 * a drag never opens a card), and a vertical wheel over it scrolls it sideways until it reaches an end, then the
 * page scrolls on. Touch and trackpads keep their native scrolling.
 */
/** `active`: whether the scroller is rendered now (re-attaches when it appears). */
export function useDragScroll(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    let start: { x: number; left: number; id: number } | null = null;
    let dragging = false;
    let swallow = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      start = { x: e.clientX, left: el.scrollLeft, id: e.pointerId };
      swallow = false;
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      if (!dragging && Math.abs(dx) > SLOP) {
        dragging = true;
        el.setPointerCapture(e.pointerId);
        el.style.scrollSnapType = "none"; // snapping would fight the drag; restored on release
        el.style.cursor = "grabbing";
      }
      if (dragging) el.scrollLeft = start.left - dx;
    };
    const up = () => {
      if (dragging) {
        swallow = true;
        el.style.scrollSnapType = "";
        el.style.cursor = "";
      }
      dragging = false;
      start = null;
    };
    const click = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; // trackpad sideways / zoom: native
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const atEnd = e.deltaY > 0 ? el.scrollLeft >= max - 1 : el.scrollLeft <= 1;
      if (atEnd) return; // let the page scroll on
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    // Images inside would start the browser's own image drag.
    const dragstart = (e: DragEvent) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dragstart", dragstart);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dragstart", dragstart);
    };
  }, [ref, active]);
}
