import { useEffect, useRef } from "react";

// Each open overlay has its own history entry, marked with its number. `live` holds the numbers of the open ones: an
// entry whose overlay is gone (closed under another one, a link pressed inside it, Forward after Back) is no step of
// its own, so landing on it goes one further back (NAV-5, docs/spec/navigation.md).
type Marked = { ametoneOverlay?: number } | null;
const live = new Set<number>();
let last = 0;

/** The overlay number of the current history entry, if it is an overlay's. */
export const overlayMark = () => (history.state as Marked)?.ametoneOverlay;

if (typeof window !== "undefined") {
  // A reload with an overlay open: the overlay is gone, its entry stays as an ordinary one.
  if (overlayMark()) history.replaceState({ ...(history.state as object), ametoneOverlay: undefined }, "");
  window.addEventListener("popstate", () =>
    setTimeout(() => {
      const at = overlayMark();
      if (at && !live.has(at)) history.back();
    }),
  );
}

/**
 * While `open`, the browser/phone Back closes the overlay instead of leaving the page: opening adds one history
 * entry; Back leaves it and calls `close`. Closing any other way removes that entry again, unless the next overlay
 * takes it over (a track's menu opening Add to…).
 */
export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const id = (last = Math.max(Date.now(), last + 1));
    const at = overlayMark();
    const entry = { ...(history.state as object | null), ametoneOverlay: id };
    if (at && !live.has(at)) history.replaceState(entry, "");
    else history.pushState(entry, "", location.href);
    live.add(id);
    const onPop = () => {
      const now = overlayMark();
      if (now && now >= id) return; // an overlay above this one was closed: this one stays
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      live.delete(id);
      setTimeout(() => {
        if (overlayMark() === id) history.back();
      });
    };
  }, [open]);
}
