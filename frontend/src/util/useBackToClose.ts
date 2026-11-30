import { useEffect, useRef } from "react";

/**
 * While `open`, the browser/phone Back closes the overlay instead of leaving the page: opening pushes one history
 * entry; Back pops it and calls `close`. Closing any other way removes that entry again.
 */
export function useBackToClose(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const marker = { youtifyOverlay: Date.now() };
    history.pushState(marker, "", location.href);
    let popped = false;
    const onPop = () => {
      popped = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && (history.state as typeof marker | null)?.youtifyOverlay === marker.youtifyOverlay) history.back();
    };
  }, [open]);
}
