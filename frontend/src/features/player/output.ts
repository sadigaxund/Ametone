// One long-lived audio output for the library player on desktops. A plain <audio> opens a new output stream on every
// track start and resume; on Linux (PipeWire/PulseAudio) opening it blocks drawing for up to a second, so the rain
// halted and jumped on every Play and Next. Routed through one AudioContext, the output opens once and stays open.
// Phones keep the plain element: no such stall there, and it is the safest path for background playback. Firefox keeps
// it too: there the routed element stalled longer than the plain one.
let ctx: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

const IDLE_SUSPEND_MS = 10 * 60 * 1000; // paused this long: let the audio device sleep (the next Play reopens it once)
/** `localStorage["ametone.output"] = "plain"` keeps the plain element (tests compare the two). */
const forced = () => {
  try {
    return localStorage.getItem("ametone.output");
  } catch {
    return null;
  }
};
// Chromium only: in Firefox (and Zen) the routed element stalled longer than the plain one (measured 2026-12-02).
const chromium = () => /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);
const wanted = () =>
  typeof window !== "undefined" && "AudioContext" in window && forced() !== "plain" && chromium() && !/Android|iPhone|iPad/i.test(navigator.userAgent);

/** Route the element through the shared output, once, from a click or key (browsers start audio only after one). */
export function routeOutput(el: HTMLAudioElement) {
  if (ctx || !wanted()) return;
  try {
    ctx = new AudioContext({ latencyHint: "playback" });
    ctx.createMediaElementSource(el).connect(ctx.destination);
  } catch {
    ctx = null; // the plain element keeps playing on its own
  }
}

/** Before Play: the output must run, or the routed element would play silently. */
export function wakeOutput() {
  clearTimeout(idleTimer);
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
}

/** After a pause: keep the output open for quick resumes, then let it sleep. */
export function restOutput() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => void ctx?.suspend().catch(() => {}), IDLE_SUSPEND_MS);
}
