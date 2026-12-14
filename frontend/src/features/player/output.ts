// One long-lived AudioContext output for desktops: on Linux each new output stream blocks drawing for up to a second.
// Phones and Firefox keep the plain element, unless Crossfade is on, which routes every element through its own gain.
let ctx: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
const gains = new Map<HTMLAudioElement, { src: MediaElementAudioSourceNode; gain: GainNode }>();
// Elements that join the output at their next track: what they play now was fetched without CORS, which an AudioContext
// hears as silence.
const waiting = new Set<HTMLAudioElement>();

/** Whether `url` is on another address than the page (blob: and the app's own files are the page's). */
function foreign(url: string): boolean {
  try {
    const u = new URL(url, location.href);
    return u.protocol !== "blob:" && u.origin !== location.origin;
  } catch {
    return false;
  }
}

/** Every track the player loads goes through here. An element on the output, or about to join it, fetches other addresses
 *  in CORS mode, so the output hears it; the others stay plain. */
export function setSource(el: HTMLAudioElement, url: string) {
  const join = waiting.has(el);
  if (gains.has(el) || join) {
    if (foreign(url)) el.crossOrigin = "anonymous";
    else el.removeAttribute("crossorigin");
  }
  el.src = url;
  if (join) {
    waiting.delete(el);
    route([el]);
  }
}

const IDLE_SUSPEND_MS = 10 * 60 * 1000; // paused this long: let the audio device sleep (the next Play reopens it once)
/** `localStorage["ametone.output"] = "plain"` keeps the plain element (tests compare the two). */
const forced = () => {
  try {
    return localStorage.getItem("ametone.output");
  } catch {
    return null;
  }
};
// Chromium only: in Firefox (and Zen) the routed element stalled longer than the plain one (measured).
const chromium = () => /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);
const wanted = () =>
  typeof window !== "undefined" && "AudioContext" in window && forced() !== "plain" && chromium() && !/Android|iPhone|iPad/i.test(navigator.userAgent);

/** Route the elements through the shared output, once each, from a click or key (browsers start audio only after one). */
function route(els: HTMLAudioElement[]) {
  try {
    ctx ??= new AudioContext({ latencyHint: "playback" });
    for (const el of els) {
      if (gains.has(el)) continue;
      const loaded = el.getAttribute("src");
      if (loaded && foreign(el.src) && el.crossOrigin !== "anonymous") {
        waiting.add(el); // its next track (setSource) brings it in
        continue;
      }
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

/** Put a new gain node in the element's path at `value` and return it: Firefox cannot cancel a running curve, so each
 *  change of plan gets its own node. */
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

let tap: AnalyserNode | null = null;

/** A meter on what plays through the shared output. Null while there is no output or no routed element; it never opens
 *  the output itself. */
export function outputMeter(): AnalyserNode | null {
  if (!ctx || !gains.size) return null;
  try {
    tap ??= ctx.createAnalyser();
    for (const { src } of gains.values()) src.connect(tap); // connecting twice is a no-op
    return tap;
  } catch {
    return null;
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
