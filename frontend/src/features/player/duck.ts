// Ducking for the Android app (the system asked for a quieter output while a navigation voice speaks): the native
// service sends "duck" / "unduck" (nativePlayback.ts). The audio is in the page, so the page lowers the elements'
// volume itself. Other code sets `volume` too (fades ramp it, a device mirroring another holds it at 0): while ducked
// each element remembers the volume it was asked for and is held at most at the ducked level; unducking gives it back
// that volume, never a fixed 1 (which would unmute a silent mirror).
import { allAudio } from "./engine";

const LEVEL = 0.2;
let ducked = false;
const wanted = new WeakMap<HTMLAudioElement, number>();
const bound = new WeakSet<HTMLAudioElement>();
// Our own writes are not a new wish: volumechange arrives later, so each element remembers what we last set.
const ours = new WeakMap<HTMLAudioElement, number>();

function set(el: HTMLAudioElement, v: number) {
  ours.set(el, v);
  try {
    el.volume = v;
  } catch {
    /* read-only on iOS */
  }
}

function onChange(el: HTMLAudioElement) {
  if (!ducked || Math.abs(el.volume - (ours.get(el) ?? -1)) < 1e-6) return;
  wanted.set(el, el.volume);
  if (el.volume > LEVEL) set(el, LEVEL);
}

export function setDucked(on: boolean) {
  if (on === ducked) return;
  ducked = on;
  for (const el of allAudio()) {
    if (!bound.has(el)) {
      el.addEventListener("volumechange", () => onChange(el));
      bound.add(el);
    }
    if (on) {
      wanted.set(el, el.volume);
      if (el.volume > LEVEL) set(el, LEVEL);
    } else {
      set(el, wanted.get(el) ?? el.volume);
    }
  }
}
