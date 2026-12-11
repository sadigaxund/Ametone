// Ducking for the Android app (the system asked for a quieter output while a navigation voice speaks): the native
// service sends "duck" / "unduck" (nativePlayback.ts). The audio is in the page, so the page lowers the elements'
// volume itself. Fades (fade.ts, crossfade.ts) ramp `volume` up to 1; while ducked every volume change is held at the
// ducked level, so a fade running through a duck never gets louder than it.
import { allAudio } from "./engine";

const LEVEL = 0.2;
let ducked = false;
let bound = false;

function hold(el: HTMLAudioElement) {
  if (ducked && el.volume > LEVEL) {
    try {
      el.volume = LEVEL;
    } catch {
      /* read-only on iOS */
    }
  }
}

export function setDucked(on: boolean) {
  ducked = on;
  for (const el of allAudio()) {
    if (!bound) el.addEventListener("volumechange", () => hold(el));
    try {
      el.volume = on ? Math.min(el.volume, LEVEL) : 1;
    } catch {
      /* read-only on iOS */
    }
  }
  bound = true;
}
