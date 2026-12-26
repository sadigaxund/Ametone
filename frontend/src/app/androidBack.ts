// The Android app's Back button asks `window.ametoneBack()` first: true when it closed an overlay or went back a screen,
// false on the start view, where the app goes to the background and keeps playing.
import { startHash, useStartView } from "@/features/library/startView";
import { overlayMark } from "@/util/useBackToClose";
import { keysBack } from "./keys/start";
import { navigate, replaceWith } from "./router";

function atStart(): boolean {
  const h = window.location.hash;
  const start = startHash(useStartView.getState().view);
  return h === start || ((h === "" || h === "#" || h === "#/" || h === "#/library") && start === "#/library");
}

function back(): boolean {
  if (keysBack()) return true;
  if (overlayMark()) {
    history.back(); // an overlay's own entry (useBackToClose): Back closes it
    return true;
  }
  if (atStart()) return false;
  const was = window.location.hash;
  history.back();
  // The first page of this session has nothing behind it: go to the start view instead.
  setTimeout(() => {
    if (window.location.hash !== was) return;
    replaceWith(startHash(useStartView.getState().view));
  }, 250);
  return true;
}

export function installAndroidBack() {
  (window as unknown as { ametoneBack?: () => boolean }).ametoneBack = back;
  // A tap on the notification of a study session.
  (window as unknown as { ametoneStudy?: () => void }).ametoneStudy = () => navigate("study");
}
