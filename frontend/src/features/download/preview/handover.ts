// Time-aligned gapless handoff (R15). The incoming element starts MUTED while the active one keeps
// playing; its playbackRate is steered until both sit on the same source time (a few ms), and only then
// does the role swap run (`engine.adopt`, the same swap the normal handoff uses). Nothing audible changes until the two clocks agree, so a late or early start cannot
// leave a gap or a time slip. If they never agree the old element simply keeps playing.
import { codecDelay, finalSrc, seekThen } from "./audioHelpers";
import type { PreviewEngine } from "./engine";

const POLL_MS = 8;
/** Not 0: a zero-volume element may run on a wall clock instead of the audio clock. */
export const SILENT = 0.001;
const TAU = 0.1; // seconds: rate = 1 - offset / TAU (offset > 0 = incoming ahead)
const MIN_RATE = 0.5;
const MAX_RATE = 4;
const TOLERANCE = 0.002;
const SMOOTHING = 0.3;
const STABLE_POLLS = 6;
const GIVE_UP_MS = 4000;
/** The incoming clock needs this long to settle (seek and buffer start-up) before its readings are trusted for the swap. */
const SETTLE_MS = 450;
/** Measured: the incoming element's clock reads about this much ahead of what is actually audible, so aim for that offset. */
const CLOCK_BIAS = 0.0035;

export interface AlignOpts {
  /** Loaded element (src set, metadata ready) that is about to take over. */
  incoming: HTMLAudioElement;
  /** Source time at `incoming`'s position 0. */
  origin: number;
  /** Seek `incoming` here (element time) before starting it (a whole file); a tail starts at 0. */
  startPos?: number;
  /** Earliest source time at which the swap may happen. */
  swapAt: number;
  /** Codec delay of the incoming mix. */
  delay: number;
  /** The mix URL that becomes `currentSrc` at the swap. */
  mix: string;
  partial: boolean;
  tailSrc: string;
  /** True once the switch was superseded (engine token or the caller's own token). */
  stale: () => boolean;
}

/** An MP3 seek snaps to a 1152-sample frame (26 ms) while currentTime reports the target: seek to a frame boundary. */
const MP3_FRAME = 1152 / 44100;

export const clampRate = (offset: number) => Math.min(MAX_RATE, Math.max(MIN_RATE, 1 - offset / TAU));

/** Resolves true after the swap, false when aborted (the old element then plays on untouched). */
export function alignedHandover(eng: PreviewEngine, o: AlignOpts): Promise<boolean> {
  return new Promise((resolve) => {
    const inc = o.incoming;
    const act = eng.active;
    let iv: ReturnType<typeof setInterval> | undefined;
    const abort = () => {
      clearInterval(iv);
      try { inc.pause(); } catch { /* ignore */ }
      inc.volume = 1;
      inc.playbackRate = 1;
      resolve(false);
    };
    const begin = () => {
      if (o.stale()) return abort();
      inc.volume = SILENT;
      inc.playbackRate = 1;
      const pr = inc.play();
      if (pr) pr.catch(() => abort());
      const t0 = performance.now();
      let stable = 0;
      let lastCt = -1;
      let smooth: number | null = null; // currentTime readings jitter by a few ms: steer and judge on a running mean
      iv = setInterval(() => {
        if (o.stale() || act.paused || performance.now() - t0 > GIVE_UP_MS) return abort();
        const ct = inc.currentTime;
        const advancing = ct > lastCt && inc.readyState >= 3;
        lastCt = ct;
        if (!advancing) {
          stable = 0;
          return;
        }
        const offset = o.origin + ct - o.delay - (eng.currentTime - eng.delay) + CLOCK_BIAS; // content time of each
        smooth = smooth == null ? offset : smooth + SMOOTHING * (offset - smooth);
        inc.playbackRate = clampRate(smooth);
        stable = Math.abs(smooth) <= TOLERANCE ? stable + 1 : 0;
        if (stable >= STABLE_POLLS && eng.currentTime >= o.swapAt && performance.now() - t0 >= SETTLE_MS) {
          clearInterval(iv);
          crossfade();
        }
      }, POLL_MS);
    };
    // Hard swap, as the normal handoff does: the incoming goes live first, then the old one pauses, so the two
    // overlap for a few ms at most. (A fade would sum two mixes whose EQ phase differs and could cancel mid-fade.)
    const crossfade = () => {
      inc.playbackRate = 1;
      inc.volume = 1;
      eng.adopt(inc, { origin: o.origin, partial: o.partial, tailSrc: o.tailSrc, delay: o.delay, mix: o.mix });
      setTimeout(() => { act.volume = 1; }, 150); // after its pause has taken effect
      resolve(true);
    };
    if (o.startPos != null) seekThen(inc, o.startPos, begin, o.stale);
    else begin();
  });
}

/** The tail's render is complete: move playback from the growing tail onto the final, seekable file (R15). */
export function upgradeTail(eng: PreviewEngine, url: string, stale: () => boolean): Promise<boolean> {
  if (eng.active.paused) {
    eng.upgradeStream(url, eng.currentTime); // paused: reload in place, nothing to align
    return Promise.resolve(true);
  }
  const inc = eng.idle;
  return new Promise((resolve) => {
    const ready = () => {
      if (stale()) return resolve(false);
      // Land a little ahead of the playhead; the rate steering slows the incoming one until the active catches up.
      void alignedHandover(eng, {
        incoming: inc, origin: 0, startPos: frameAligned(eng.currentTime + 0.3, url), swapAt: eng.currentTime, delay: codecDelay(url), mix: url, partial: false, tailSrc: "", stale,
      }).then(resolve);
    };
    const onMeta = () => {
      if (inc.readyState < 1) return;
      inc.removeEventListener("loadedmetadata", onMeta);
      inc.removeEventListener("canplay", onMeta);
      ready();
    };
    inc.addEventListener("loadedmetadata", onMeta);
    inc.addEventListener("canplay", onMeta);
    inc.src = finalSrc(url);
    inc.load();
  });
}

const frameAligned = (t: number, url: string) => (codecDelay(url) > 0 ? Math.ceil(t / MP3_FRAME) * MP3_FRAME : t);
