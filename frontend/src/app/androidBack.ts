// The Android app's Back button (docs/plan.md 22, owner 2026-12-07): the native side (ametone-android MainActivity)
// asks `window.ametoneBack()` first. It closes an open overlay or goes back a screen and answers true; on the start
// view (Settings › Library Opens On) it answers false and the app goes to the background, never closing, so the
// music keeps playing and the page is not reloaded (a reload was a new device: "another device with my name").
import { startHash, useStartView } from "@/features/library/startView";

function atStart(): boolean {
  const h = window.location.hash;
  const start = startHash(useStartView.getState().view);
  return h === start || ((h === "" || h === "#" || h === "#/" || h === "#/library") && start === "#/library");
}

function back(): boolean {
  if ((history.state as { ametoneOverlay?: number } | null)?.ametoneOverlay) {
    history.back(); // an overlay's own entry (useBackToClose): Back closes it
    return true;
  }
  if (atStart()) return false;
  const was = window.location.hash;
  history.back();
  // The first page of this session has nothing behind it: go to the start view instead.
  setTimeout(() => {
    if (window.location.hash !== was) return;
    history.replaceState(null, "", window.location.pathname + window.location.search + startHash(useStartView.getState().view));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, 250);
  return true;
}

export function installAndroidBack() {
  (window as unknown as { ametoneBack?: () => boolean }).ametoneBack = back;
}
