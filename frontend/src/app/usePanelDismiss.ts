import { useEffect, type RefObject } from "react";

const LAYER = "[data-radix-popper-content-wrapper], [role=dialog]:not([data-in-page]), [role=alertdialog]";

/** A panel drawn in the page closes on Esc and on a press outside it; a list or dialog opened from it counts as inside. */
export function usePanelDismiss(open: boolean, refs: RefObject<HTMLElement | null>[], close: () => void) {
  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) => {
      const el = t instanceof Element ? t : t instanceof Node ? t.parentElement : null;
      return !!el && (refs.some((r) => r.current?.contains(el)) || !!el.closest(LAYER));
    };
    const down = (e: PointerEvent) => { if (!inside(e.target)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(LAYER)) close(); };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key);
    };
  }, [open, close, refs]);
}
