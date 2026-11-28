// R15 · switch to a mix that is not rendered yet, while audio plays, without waiting for the full
// render. The server renders that mix from `t0` (a "tail", `/stream?...&from=t0`); the standby element
// loads it, and once it is buffered it is steered onto the playhead and swapped in (handover.ts).
// If the tail is not ready in time the old mix plays on untouched and a later t0 is tried; after
// two failed tries the caller falls back to waiting for the full render.
import { previewCancel, previewPrepare } from "@/api";
import { usePreview } from "@/stores/previewStore";
import { bufferedEnd, codecDelay, GECKO } from "./audioHelpers";
import type { PreviewEngine } from "./engine";
import { alignedHandover, SILENT } from "./handover";

/** Seconds of playback between the click and t0 on the first try; adapted from measured readiness. */
let lead = 1.1;
const MIN_LEAD = 0.9;
/** The tail starts this long before t0: its muted clock needs a moment to settle before the swap at t0. */
const PRE_ROLL = 0.5;
const MAX_LEAD = 6;
/** Buffered audio the standby needs before it may start (it is then steered at up to 4x). */
const MIN_BUFFER = 1.5;
/** The tail must be ready this long before the playhead reaches t0. */
const SAFETY = 0.2;
/** The muted standby starts this long before t0 so its clock is running when the swap is due. */
const ARM_BEFORE = 0.12;
const TRIES = 2;
/** The server did not echo `from` (an older build ignores it and would stream the whole mix): no tails this session. */
let unsupported = false;

export const tailUrl = (mix: string, from: number) => `${mix}&from=${from.toFixed(3)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface TailRun {
  /** The tail currently audible / being prepared. */
  url: string;
  from: number;
}

/** Cancel the server render of a tail (fire and forget). */
export const dropTail = (turl: string) => void previewCancel(turl).catch(() => {});

/**
 * Try to move playback onto a tail of `mix`. Resolves with the tail once it is audible, or null when it
 * could not be done (superseded, no room before the end of the range, or both tries failed).
 */
export async function tailSwitch(eng: PreviewEngine, mix: string, stale: () => boolean): Promise<TailRun | null> {
  for (let attempt = 0; attempt < TRIES; attempt++) {
    if (stale() || unsupported || GECKO) return null;
    const t0 = eng.currentTime + lead * (attempt + 1);
    const p = usePreview.getState();
    if (t0 > Math.min(p.end || p.duration, p.duration) - 2) return null; // too close to the end: just wait
    const from = t0 - PRE_ROLL;
    const turl = tailUrl(mix, from);
    const token = eng.beginSwitch();
    const isStale = () => stale() || eng.isStale(token);
    const inc = eng.idle;
    const tStart = performance.now();
    const tm: Record<string, number> = {};
    const mark = (n: string) => () => { tm[n] ??= Math.round(performance.now() - tStart); };
    const onMeta = mark("loadedmetadata");
    const onCan = mark("canplay");
    inc.addEventListener("loadedmetadata", onMeta);
    inc.addEventListener("canplay", onCan);
    const done = (ok: boolean) => {
      inc.removeEventListener("loadedmetadata", onMeta);
      inc.removeEventListener("canplay", onCan);
      if (!ok) dropTail(turl);
    };
    try {
      const st = await previewPrepare(turl, true);
      if (st.from == null || Math.abs(st.from - from) > 0.002) {
        unsupported = true; // never trust a stream whose start we cannot verify: it would play from the wrong time
        done(false);
        return null;
      }
    } catch {
      done(false);
      return null;
    }
    tm.prepare = Math.round(performance.now() - tStart);
    if (isStale()) { done(false); return null; }
    inc.volume = SILENT;
    inc.playbackRate = 1;
    inc.preload = "auto";
    inc.src = turl;
    inc.load();
    let ready = false;
    while (!isStale() && eng.currentTime < t0 - SAFETY) {
      if (inc.readyState >= 3 && bufferedEnd(inc) >= MIN_BUFFER) { ready = true; break; }
      await sleep(15);
    }
    if (isStale()) { done(false); return null; }
    if (!ready) {
      console.info(`[tail] try ${attempt + 1} not ready in time (lead ${(lead * (attempt + 1)).toFixed(2)} s, readyState ${inc.readyState}, buffered ${bufferedEnd(inc).toFixed(2)} s)`, tm);
      try { inc.pause(); } catch { /* ignore */ }
      done(false);
      continue;
    }
    tm.ready = Math.round(performance.now() - tStart);
    while (!isStale() && eng.currentTime < from - ARM_BEFORE) await sleep(8);
    if (isStale()) { done(false); return null; }
    const swapped = await alignedHandover(eng, { incoming: inc, origin: from, swapAt: t0, delay: codecDelay(mix), mix, partial: true, tailSrc: turl, stale: isStale });
    tm.swapped = Math.round(performance.now() - tStart);
    console.info(`[tail] ${swapped ? "swapped" : "alignment failed"} t0=${t0.toFixed(2)}`, tm);
    done(swapped);
    if (swapped) {
      // Next time: enough lead for the slowest readiness seen, plus margin.
      lead = Math.min(MAX_LEAD, Math.max(MIN_LEAD, (tm.ready / 1000) * 1.3 + 0.5));
      return { url: turl, from };
    }
  }
  return null;
}
