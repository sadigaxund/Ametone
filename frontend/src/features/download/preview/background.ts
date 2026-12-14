// On a phone Import's player pauses when the app leaves the screen or the screen turns off, and keeps its place (IMP-73).
import { pauseLive } from "@/features/backdrop/live";
import { deviceKind } from "@/features/player/device";
import { pausePreview } from "./controller";

export function pauseOffScreen() {
  if (deviceKind() !== "phone") return;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") return;
    pausePreview(); // also one still loading
    pauseLive(); // the phone editor's own player
  });
}
