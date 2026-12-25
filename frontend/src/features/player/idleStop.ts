// Stop When Idle For (Settings › Playback, this device, PLY-65): nobody touched anything for the chosen hours while music
// plays, so it fades out, the page goes black and the music is paused at its place. The first touch only wakes the page.
import { create } from "zustand";
import { restVisuals } from "@/util/idle";
import { usePlayer } from "@/stores/playerStore";
import { controlling } from "./controlState";
import { allAudio, getAudio, soundsHere } from "./engine";

export const IDLE_CHOICES = [0, 1, 2, 3, 4] as const;
const KEY = "ametone.idleStop";
const HOUR = 3_600_000;
export const IDLE_FADE_MS = 30_000;
const SWALLOW_MS = 500; // the rest of the touch that woke the page

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (IDLE_CHOICES as readonly number[]).includes(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** `hours`: 0 = off. `phase`: the music fading out with the page, or stopped behind a black page. */
export const useIdleStop = create<{ hours: number; phase: "off" | "fading" | "black"; stopped: boolean }>(() => ({ hours: read(), phase: "off", stopped: false }));

export function setIdleStop(hours: number) {
  useIdleStop.setState({ hours });
  used = Date.now();
  try {
    localStorage.setItem(KEY, String(hours));
  } catch {
    /* this session only */
  }
}

let used = Date.now(); // the clock, not a timer: it also counts while the page sleeps
let fadeFrom = 0;
let stepTimer: ReturnType<typeof setInterval> | undefined;
let swallowUntil = 0;
let held = () => false;
/** While this says so nothing stops (a Study session runs). */
export const holdIdleStop = (fn: () => boolean) => void (held = fn);

const setVolumes = (v: number) => {
  for (const el of allAudio()) {
    try {
      el.volume = v;
    } catch {
      /* read-only on iOS */
    }
  }
};

function show(phase: "off" | "fading" | "black") {
  if (useIdleStop.getState().phase === phase) return;
  useIdleStop.setState({ phase });
  restVisuals(phase === "black");
}

/** Someone is there: a touch, a key, a headset, another device. True when it only brought the sound back. */
export function noteUse(): boolean {
  used = Date.now();
  const { phase, stopped } = useIdleStop.getState();
  if (stopped) useIdleStop.setState({ stopped: false });
  if (phase === "off") return false;
  clearInterval(stepTimer);
  show("off");
  if (phase === "fading") setVolumes(1);
  return phase === "fading";
}

/** How dark the page is, 0 to 1 (`[data-idle-cover]` in styles/app.css). */
const dark = (k: number) => document.documentElement.style.setProperty("--idle-dark", Math.min(1, k).toFixed(3));

function fade() {
  dark(0);
  fadeFrom = Date.now();
  show("fading");
  clearInterval(stepTimer);
  stepTimer = setInterval(() => {
    if (!soundsHere()) { // paused some other way
      clearInterval(stepTimer);
      setVolumes(1);
      return show("off");
    }
    const k = (Date.now() - fadeFrom) / IDLE_FADE_MS;
    dark(k);
    if (k < 1) return setVolumes(1 - k);
    clearInterval(stepTimer);
    useIdleStop.setState({ stopped: true }); // Background Sound stays silent too
    getAudio().pause();
    setVolumes(1);
    show(document.hidden ? "off" : "black"); // a phone whose screen is off already: nothing to darken
  }, 200);
}

function check() {
  const { hours, phase } = useIdleStop.getState();
  if (phase !== "off") return;
  if (!hours || !usePlayer.getState().playing || !soundsHere() || controlling() || held()) {
    if (!usePlayer.getState().playing || held()) used = Date.now(); // counted from when the music starts
    return;
  }
  if (Date.now() - used >= hours * HOUR) fade();
}

const TOUCHES = ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "keydown", "keyup", "contextmenu"] as const;

/** Registered before the page's own listeners: the touch that wakes the page presses nothing. */
function listen() {
  const swallow = (e: Event) => {
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
  };
  for (const t of TOUCHES) {
    window.addEventListener(t, (e) => {
      if (useIdleStop.getState().phase !== "off") {
        swallowUntil = performance.now() + SWALLOW_MS;
        noteUse();
        swallow(e);
      } else if (performance.now() < swallowUntil) swallow(e);
      else used = Date.now();
    }, { capture: true, passive: false });
  }
  for (const t of ["pointermove", "wheel"]) window.addEventListener(t, () => {
    if (useIdleStop.getState().phase !== "off") swallowUntil = performance.now() + SWALLOW_MS;
    noteUse();
  }, { capture: true, passive: true });
  setInterval(check, 5000);
}
listen();
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
