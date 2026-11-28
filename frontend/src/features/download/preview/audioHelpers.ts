// Small element helpers used by the preview engine.

const SEEK_RETRY_MS = 80;
const SEEK_MAX_TRIES = 50;

/** Run `fn` once `el` has metadata for its new src; fires once, then unhooks. */
export function whenReady(el: HTMLAudioElement, fn: () => void) {
  const events = ["loadedmetadata", "canplay", "canplaythrough"];
  let fired = false;
  const go = () => {
    if (fired || el.readyState < 1) return;
    fired = true;
    events.forEach((ev) => el.removeEventListener(ev, go));
    fn();
  };
  events.forEach((ev) => el.addEventListener(ev, go));
  if (el.readyState >= 1) go();
}

/** Seek `el` to `pos`, re-issuing the seek until it lands, then call `done`. */
export function seekThen(el: HTMLAudioElement, pos: number, done: () => void, cancelled: () => boolean) {
  if (pos <= 0.25) {
    done();
    return;
  }
  let tries = 0;
  let finished = false;
  const landed = () => Math.abs(el.currentTime - pos) <= 0.5;
  const onSeeked = () => {
    if (landed()) finish();
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    clearInterval(iv);
    el.removeEventListener("seeked", onSeeked);
    done();
  };
  const iv = setInterval(() => {
    if (cancelled()) { finish(); return; }
    if (landed()) { finish(); return; }
    try { el.currentTime = pos; } catch { /* ignore */ }
    if (++tries > SEEK_MAX_TRIES) finish(); // ~4 s of retries -> play wherever it is
  }, SEEK_RETRY_MS);
  el.addEventListener("seeked", onSeeked);
  try { el.currentTime = pos; } catch { /* ignore */ }
}

/** Options for `PreviewEngine.playPreview`. */
export interface PlayOpts {
  /** The mix is a growing render stream (not seekable yet). */
  partial?: boolean;
  /** Re-load the same URL (stream -> final file) instead of replaying in place. */
  reload?: boolean;
  /** Resume at exactly `seekTo` (no handoff offset). */
  exact?: boolean;
  /** The element's own URL when it differs from the mix URL (a tail: `<mix>&from=<origin>`). */
  src?: string;
  /** Source time at the loaded element's position 0 (a tail's start); 0 for a whole file. */
  origin?: number;
}

/** End of the last buffered range (what a non-seekable stream can still seek into). */
export function bufferedEnd(el: HTMLAudioElement): number {
  const b = el.buffered;
  return b.length ? b.end(b.length - 1) : 0;
}

/** Swap `el` onto `url` at `pos` without starting playback. */
export function reloadInPlace(el: HTMLAudioElement, url: string, pos: number) {
  whenReady(el, () => {
    try { el.currentTime = pos; } catch { /* ignore */ }
  });
  el.src = url;
  el.load();
}

/**
 * Seconds an element's audio lags the source clock because of the codec: a fast-preview MP3 carries the
 * LAME encoder delay (1105 samples at 44.1 kHz, no gapless header is written), FLAC carries none.
 * The handover aligns CONTENT (`origin + currentTime - delay`), so hq <-> fast switches stay seamless.
 */
export const codecDelay = (mixUrl: string) => (/[?&]quality=fast(&|$)/.test(mixUrl) ? 1105 / 44100 : 0);

/**
 * URL an element loads for a FINISHED mix file. It differs from the live-stream URL of the same mix because
 * Firefox reuses the earlier non-seekable chunked response for an identical URL, so seeks on the final file never
 * land and playback restarts at 0. The server ignores the extra param; it is stable, so the browser cache still works.
 */
export const finalSrc = (url: string) => `${url}${url.includes("?") ? "&" : "?"}file=1`;

/**
 * Gecko (Firefox, Zen). Its media clock moves in ~40 ms steps and applies playbackRate late, so the tail's
 * clock steering cannot lock: measured 30-136 ms slips and a 12 ms dropout. Gecko keeps the wait-for-full switch.
 */
export const GECKO = typeof navigator !== "undefined" && /gecko\/\d/i.test(navigator.userAgent) && !/like gecko/i.test(navigator.userAgent);
