import { useEffect, type RefObject } from "react";

// The empty now-playing card on a computer ends where the Library's list header ends (owner, 2026-12-08). The header
// reports its bottom edge (page coordinates) as --list-header-bottom on the page root; the card's height is
// calculated from it. Only a header that is shown counts (kept pages stay mounted, hidden). Pages without a list
// header (Browse) keep the last edge a header reported, remembered on this device, so the card is one height
// throughout the Library (owner, 2026-12-10).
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
  useEffect(() => {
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
