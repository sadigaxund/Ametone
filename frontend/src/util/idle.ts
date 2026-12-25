// Idle: no click, key, touch, wheel or pointer movement on the page. The background
// visuals rest while the page is hidden, or 2 minutes idle without focus; Background Sound has its own longer limit.
import { create } from "zustand";

const REST_AFTER_MS = 2 * 60 * 1000;

interface Idle {
  /** performance.now() of the last input. */
  lastInput: number;
  /** False while the visuals should rest. */
  awake: boolean;
}

export const useIdle = create<Idle>(() => ({ lastInput: performance.now(), awake: true }));

const inputListeners = new Set<() => void>();
/** Called (at most every 2 s) on input; returns the unsubscribe. */
export function onInput(fn: () => void): () => void {
  inputListeners.add(fn);
  return () => inputListeners.delete(fn);
}

let resting = false;
/** The visuals rest whatever else (the black page after the idle time). */
export function restVisuals(on: boolean) {
  resting = on;
  useIdle.setState({ awake: !on && !document.hidden });
}

let started = false;
/** Start listening once; safe to call from every user. */
export function startIdle() {
  if (started || typeof window === "undefined") return;
  started = true;
  const check = () => {
    const quiet = performance.now() - useIdle.getState().lastInput > REST_AFTER_MS;
    const awake = !resting && !document.hidden && (document.hasFocus() || !quiet);
    if (awake !== useIdle.getState().awake) useIdle.setState({ awake });
  };
  let lastNotified = 0;
  const input = () => {
    const now = performance.now();
    useIdle.setState({ lastInput: now });
    check(); // wakes at once
    if (now - lastNotified > 2000) {
      lastNotified = now;
      inputListeners.forEach((fn) => fn());
    }
  };
  for (const e of ["pointermove", "pointerdown", "keydown", "touchstart", "wheel"]) window.addEventListener(e, input, { passive: true });
  window.addEventListener("focus", check);
  window.addEventListener("blur", check);
  document.addEventListener("visibilitychange", check);
  setInterval(check, 15000);
}

// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
