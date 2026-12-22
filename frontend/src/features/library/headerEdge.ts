import { useLayoutEffect, type RefObject } from "react";

// The visible list header reports its bottom edge as --list-header-bottom, where the empty now-playing card ends.
// Pages without a list header keep the last edge, remembered on this device.
const shown = new Map<Element, number>();
const KEY = "ametone.listHeaderBottom";

function publish() {
  const v = [...shown.values()].find((b) => b > 0);
  if (v) {
    try {
      localStorage.setItem(KEY, String(Math.round(v)));
    } catch {
      /* this visit only */
    }
  }
  const keep = v || Number(localStorage.getItem(KEY)) || 0;
  const root = document.documentElement.style;
  if (keep > 0) root.setProperty("--list-header-bottom", `${Math.round(keep)}px`);
  else root.removeProperty("--list-header-bottom");
}

// Before any header is shown (the Library opening on Browse): the remembered edge.
if (typeof window !== "undefined") publish();

export function useHeaderEdge(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      shown.set(el, r.height > 0 ? r.bottom + window.scrollY : 0);
      publish();
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => {
      ro.disconnect();
      shown.delete(el);
      publish();
    };
  }, [ref]);
}
