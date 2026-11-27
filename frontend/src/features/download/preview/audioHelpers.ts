// Small element helpers used by the preview engine (ported from static/preview.js).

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
