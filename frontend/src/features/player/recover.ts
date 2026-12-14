// A library track that fails to load (an error, or "waiting" for 10 s while it should play) is loaded once more,
// straight from the server and at the same position: `&net=1` makes the service worker skip this browser's stored
// copy (public/sw.js). Each failure is written to the console, which the desktop app keeps in renderer.log and Android
// in its system log, so the next report comes with its cause (2026-12-04: a halt after a pause left no trace).
import { rebase, withParam } from "@/api/server";
import { setSource } from "./output";
import { getAudio, onAudio } from "./engine";
const STALL_MS = 10_000;
let retried = "";
let stallTimer: ReturnType<typeof setTimeout> | undefined;

/** Try the one reload for this track. False when it was already tried (the caller reports the failure). */
export function recoverOnce(el: HTMLAudioElement, why: string): boolean {
  const src = el.getAttribute("src") || "";
  const err = el.error ? ` (media error ${el.error.code}${el.error.message ? `: ${el.error.message}` : ""})` : "";
  console.error(`Ametone player: ${why}${err} at ${el.currentTime.toFixed(1)} s of ${src}`);
  if (!src || src.includes("net=1") || retried === src) return false;
  retried = src;
  // A stored copy (blob address, the Android app) retries from the server.
  // On the address in use: the track may have started on another address of the server (docs/plan.md 17.6).
  const server = rebase(src.startsWith("blob:") ? el.dataset.server || "" : src);
  if (!server) return false;
  const at = el.currentTime;
  const play = !el.paused || why === "stalled";
  // A file on this phone has no service worker in front of it: the same address once more (2026-12-06: "&net=1" on
  // it became part of the file name, so the retry could never work).
  setSource(el, server.includes("/_capacitor_") ? server : withParam(server, "net=1"));
  el.addEventListener(
    "loadedmetadata",
    () => {
      try {
        el.currentTime = at;
      } catch {
        /* the start, then */
      }
      if (play) void el.play().catch(() => {});
    },
    { once: true },
  );
  return true;
}

/** Watch for a load that never resumes; `giveUp` runs when the one reload has already been used. */
export function watchStalls(giveUp: () => void) {
  onAudio("waiting", (el) => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => {
      if (el !== getAudio() || el.paused || el.readyState >= 3) return;
      if (!recoverOnce(el, "stalled")) giveUp();
    }, STALL_MS);
  });
  for (const ev of ["playing", "pause", "canplay", "emptied"] as const) onAudio(ev, () => clearTimeout(stallTimer));
}
