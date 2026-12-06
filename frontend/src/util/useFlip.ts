import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * FLIP glide for children that change place when their container changes layout (Browse's row <-> grid): call
 * `capture()` just before the change; after it renders, each child (matched by `data-flip`) slides from where it was,
 * and the container's height eases from its old height, so what follows moves with it. Off under Reduce Motion.
 */
export function useFlip(ref: RefObject<HTMLElement | null>, dep: unknown) {
  const before = useRef<{ rects: Map<string, DOMRect>; height: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const old = before.current;
    before.current = null;
    if (!el || !old || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const css = getComputedStyle(document.documentElement);
    // The build may write the token in seconds (".22s") or milliseconds: read either.
    const raw = css.getPropertyValue("--duration-glide").trim();
    const duration = (raw.endsWith("ms") ? parseFloat(raw) : parseFloat(raw) * 1000) || 220;
    const easing = css.getPropertyValue("--ease-standard").trim() || "ease";
    for (const c of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const was = old.rects.get(c.dataset.flip!);
      const now = c.getBoundingClientRect();
      if (!was) {
        c.animate({ opacity: [0, 1] }, { duration, easing });
        continue;
      }
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (dx || dy) c.animate({ transform: [`translate(${dx}px, ${dy}px)`, "none"] }, { duration, easing });
    }
    const h = el.getBoundingClientRect().height;
    if (Math.abs(h - old.height) > 0.5) el.animate({ height: [`${old.height}px`, `${h}px`] }, { duration, easing });
  }, [ref, dep]);
  return () => {
    const el = ref.current;
    if (!el) return;
    const rects = new Map<string, DOMRect>();
    for (const c of el.querySelectorAll<HTMLElement>("[data-flip]")) rects.set(c.dataset.flip!, c.getBoundingClientRect());
    before.current = { rects, height: el.getBoundingClientRect().height };
  };
}
