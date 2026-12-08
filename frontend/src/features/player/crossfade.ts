// Crossfade (owner 2026-12-09, Settings › Playback): the next track starts on the player's second element while this
// one plays its last seconds; both fades are scheduled on the AudioContext's clock (equal-power curves: two different
// songs, so the loudness stays even). Only while it is known to keep running: the page on screen and the shared output
// running; anything else is today's cut (the next track starts at "ended"). Off = no audio engine at all.
import { freshGain, gainOf, routeForFade } from "./output";
import { useCrossfade } from "./crossfadePrefs";

let elements: () => HTMLAudioElement[] = () => [];
/** engine.ts hands over its two elements once they exist. */
export function bindElements(fn: () => HTMLAudioElement[]) {
  elements = fn;
}

/** From a click or key (Settings, or the first press on the page): route both elements while a click allows it. */
export function prepareCrossfade() {
  if (useCrossfade.getState().seconds) routeForFade(elements());
}

/**
 * Seconds left of `el` when its end should fade into the next track now, else 0. Never routes here: an output opened
 * without a click starts suspended and would silence the playing track.
 */
export function fadeWindow(el: HTMLAudioElement): number {
  const secs = useCrossfade.getState().seconds;
  if (!secs || pending || tail || el.paused || document.visibilityState !== "visible") return 0;
  const d = el.duration;
  if (!Number.isFinite(d) || d <= 0) return 0;
  const left = d - el.currentTime;
  if (left > Math.min(secs, d / 3) || left < 0.3) return 0;
  const ok = elements().every((x) => gainOf(x)?.ctx.state === "running");
  return ok ? left : 0;
}

let requested = false;
/** The next loadTrack fades in over the playing track instead of cutting it (asked once, by events.ts). */
export const requestFade = () => { requested = true; };
export const takeFadeRequest = () => { const r = requested; requested = false; return r; };

let pending: { old: HTMLAudioElement; next: HTMLAudioElement } | null = null;
let tail: { el: HTMLAudioElement; timer: ReturnType<typeof setTimeout> } | null = null;

const curve = (up: boolean) => {
  const c = new Float32Array(64);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * (Math.PI / 2);
    c[i] = up ? Math.sin(x) : Math.cos(x);
  }
  return c;
};

/** Set the element's gain (over `rampS`), from where it is now, whatever was scheduled before (a fresh node). */
function hold(el: HTMLAudioElement, value: number, rampS = 0) {
  const g = gainOf(el);
  if (!g) return;
  const v = g.gain.gain.value, t = g.ctx.currentTime;
  const p = freshGain(el, rampS ? v : value)?.gain;
  if (p && rampS) {
    p.setValueAtTime(v, t);
    p.linearRampToValueAtTime(value, t + rampS);
  }
}

/** `next` was just pointed at the next track: silent until it sounds, then both fades start together. */
export function beginFade(old: HTMLAudioElement, next: HTMLAudioElement) {
  pending = { old, next };
  hold(next, 0);
  next.addEventListener("playing", () => { if (pending?.next === next) startFade(old, next); }, { once: true });
}

function startFade(old: HTMLAudioElement, next: HTMLAudioElement) {
  pending = null;
  const a = gainOf(old), b = gainOf(next);
  if (!a || !b) return endTail(old);
  const t = a.ctx.currentTime;
  // Whatever is left of the old track; at least a short blend when the next one took long to start.
  const dur = Math.max(0.3, (Number.isFinite(old.duration) ? old.duration : 0) - old.currentTime);
  freshGain(old, 1)?.gain.setValueCurveAtTime(curve(false), t, dur);
  freshGain(next, 0)?.gain.setValueCurveAtTime(curve(true), t, dur);
  tail = { el: old, timer: setTimeout(() => endTail(old), dur * 1000 + 250) };
  old.addEventListener("ended", () => endTail(old), { once: true });
}

/** The old track is done: it lets go of its stream and is ready to be the next fade's element. */
function endTail(el: HTMLAudioElement) {
  if (tail?.el === el) {
    clearTimeout(tail.timer);
    tail = null;
  }
  el.pause();
  el.removeAttribute("src");
  el.load();
  hold(el, 1);
}

/** A press (pause, seek, another track, close) ends a fade at once: the old track goes in 60 ms, the new one is full. */
export function cutTail() {
  requested = false;
  if (pending) {
    const { old, next } = pending;
    pending = null;
    hold(next, 1);
    hold(old, 0, 0.06);
    setTimeout(() => endTail(old), 80);
  }
  if (tail) {
    const el = tail.el;
    clearTimeout(tail.timer);
    tail = null;
    hold(el, 0, 0.06);
    setTimeout(() => endTail(el), 80);
    for (const x of elements()) if (x !== el) hold(x, 1, 0.06);
  }
}

/** For checks: whether a fade is running or waiting for the next track to sound. */
export const fading = () => !!(pending || tail);

// For checks (like ametoneBackdropReport): `ametoneCrossfadeReport()` in the console gives each element's state.
if (typeof window !== "undefined") {
  const w = window as unknown as { ametoneCrossfadeReport: () => unknown; ametoneCrossfadeSeek: (left: number) => void };
  /** Move the playing track to `left` seconds before its end (tests/crossfade-check.mjs). */
  w.ametoneCrossfadeSeek = (left) => {
    const el = elements().find((x) => !x.paused);
    if (el && Number.isFinite(el.duration)) el.currentTime = Math.max(0, el.duration - left);
  };
  w.ametoneCrossfadeReport = () => ({
    fading: fading(),
    elements: elements().map((el) => ({
      src: el.getAttribute("src") ?? "", paused: el.paused, time: el.currentTime, duration: el.duration,
      gain: gainOf(el)?.gain.gain.value ?? null, state: gainOf(el)?.ctx.state ?? null,
    })),
  });
}
