// One long-lived audio output for the library player on desktops. A plain <audio> opens a new output stream on every
// track start and resume; on Linux (PipeWire/PulseAudio) opening it blocks drawing for up to a second, so the rain
// halted and jumped on every Play and Next. Routed through one AudioContext, the output opens once and stays open.
// Phones keep the plain element: no such stall there, and it is the safest path for background playback. Firefox keeps
// it too: there the routed element stalled longer than the plain one.
// Crossfade (crossfade.ts) routes the player's elements everywhere, once it is turned on: each element plays through
// its own GainNode, so the fade runs on the audio clock.
let ctx: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
const gains = new Map<HTMLAudioElement, { src: MediaElementAudioSourceNode; gain: GainNode }>();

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

/** Route the elements through the shared output, once each, from a click or key (browsers start audio only after one). */
function route(els: HTMLAudioElement[]) {
  try {
    ctx ??= new AudioContext({ latencyHint: "playback" });
    for (const el of els) {
      if (gains.has(el)) continue;
      const g = ctx.createGain();
      const src = ctx.createMediaElementSource(el);
      src.connect(g).connect(ctx.destination);
      gains.set(el, { src, gain: g });
    }
  } catch {
    /* the plain elements keep playing on their own */
  }
}

/** On desktop Chromium the player always goes through the shared output. */
export function routeOutput(els: HTMLAudioElement[]) {
  if (wanted()) route(els);
}

/** Crossfade is on: route the elements wherever an AudioContext exists. True when both have a gain. */
export function routeForFade(els: HTMLAudioElement[]): boolean {
  if (typeof window === "undefined" || !("AudioContext" in window) || forced() === "plain") return false;
  route(els);
  return els.every((el) => gains.has(el));
}

/** The element's gain on the shared output, and the clock it runs on; null while it plays on its own. */
export function gainOf(el: HTMLAudioElement): { gain: GainNode; ctx: AudioContext } | null {
  const g = gains.get(el);
  return g && ctx ? { gain: g.gain, ctx } : null;
}

/**
 * Put a new gain node in the element's path at `value` and return it. A running curve cannot be changed or cancelled
 * everywhere (Firefox refuses new events inside one and has no cancelAndHoldAtTime), so a change of plan gets a node of
 * its own instead.
 */
export function freshGain(el: HTMLAudioElement, value: number): GainNode | null {
  const g = gains.get(el);
  if (!g || !ctx) return null;
  const next = ctx.createGain();
  next.gain.value = value;
  next.connect(ctx.destination);
  g.src.connect(next);
  g.src.disconnect(g.gain);
  g.gain.disconnect();
  g.gain = next;
  return next;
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
