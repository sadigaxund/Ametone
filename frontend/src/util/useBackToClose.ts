import { useEffect, useRef } from "react";

// Each open overlay has a numbered history entry; `live` holds the open ones. Landing on an entry whose overlay is gone
// goes one further back (NAV-5, docs/spec/navigation.md).
type Marked = { ametoneOverlay?: number } | null;
const live = new Set<number>();
let last = 0;
// A closed overlay's step back arrives when the browser gets to it: what opens meanwhile adds its entry after it.
let leaving: ReturnType<typeof setTimeout> | undefined;
const waiting = new Set<() => void>();
function arrived() {
  clearTimeout(leaving);
  leaving = undefined;
  const all = [...waiting];
  waiting.clear();
  all.forEach((fn) => fn());
}
function leave() {
  clearTimeout(leaving);
  leaving = setTimeout(arrived, 1500); // a step that never comes holds nothing up
  history.back();
}

/** The overlay number of the current history entry, if it is an overlay's. */
export const overlayMark = () => (history.state as Marked)?.ametoneOverlay;

if (typeof window !== "undefined") {
  // A reload with an overlay open: the overlay is gone, its entry stays as an ordinary one.
  if (overlayMark()) history.replaceState({ ...(history.state as object), ametoneOverlay: undefined }, "");
  window.addEventListener("popstate", () => {
    if (leaving) arrived();
    setTimeout(() => {
      const at = overlayMark();
      if (at && !live.has(at) && !leaving) leave();
    });
  });
}

/** While `open`, Back closes the overlay: opening adds a history entry, and closing another way removes it, unless the next
 *  overlay takes it over. */
export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const id = (last = Math.max(Date.now(), last + 1));
    const onPop = () => {
      const now = overlayMark();
      if (now && now >= id) return; // an overlay above this one was closed: this one stays
      closeRef.current();
    };
    const enter = () => {
      const at = overlayMark();
      const entry = { ...(history.state as object | null), ametoneOverlay: id };
      if (at && !live.has(at)) history.replaceState(entry, "");
      else history.pushState(entry, "", location.href);
      live.add(id);
      window.addEventListener("popstate", onPop);
    };
    if (leaving) waiting.add(enter);
    else enter();
    return () => {
      waiting.delete(enter);
      window.removeEventListener("popstate", onPop);
      live.delete(id);
      setTimeout(() => {
        if (overlayMark() === id && !leaving) leave();
      });
    };
  }, [open]);
}
