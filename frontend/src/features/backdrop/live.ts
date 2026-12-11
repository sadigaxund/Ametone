// Music measured as it plays (docs/plan.md 17.1): Import's preview is not a library track, so it has no stored
// analysis; while it plays, its own sound is measured here from an AnalyserNode, 30 times a second, into the same
// shape the stored analysis gives (nine bands, the 48-point spectrum, kick / snare / hat hits; dB under the loudest
// moment heard). The logo's music on the page gets each frame directly, the backdrop's thread through `onLiveFrame`.
// The preview stays its own: no queue, no stats, the player keeps its paused track.
import { create } from "zustand";
import { liveHit, setLive, type HitKind, type LiveFrame } from "./musicCore";

/** Something playing that the logo can pause and resume (Import's preview). */
export interface LiveSource {
  analyser: AnalyserNode;
  /** The player's own sound, measured while it has no analysis: it is not a preview, so the logo neither pauses nor resumes it. */
  quiet?: boolean;
  pause(): void;
  resume(): void;
}

/** Whether a live source plays now (the logo reads it). */
export const useLive = create<{ playing: boolean }>(() => ({ playing: false }));

let source: LiveSource | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<(f: LiveFrame | null, hits: HitKind[]) => void>();

/** Each measured frame (null: the live music stopped). */
export function onLiveFrame(fn: (f: LiveFrame | null, hits: HitKind[]) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** The logo's tap: pause or resume the live source. */
export const pauseLive = () => (source && !source.quiet ? source.pause() : undefined);
export const resumeLive = () => (source && !source.quiet ? source.resume() : undefined);
/** Whether a live source is there to resume (the logo's dots). */
export const hasLive = () => !!source && !source.quiet;

const NB = 9, SPEC = 48, FPS = 30;
const edges = (n: number) => Array.from({ length: n + 1 }, (_, i) => 40 * (12000 / 40) ** (i / n));
const GROUPS: Record<HitKind, number[]> = { low: [0, 1], mid: [3, 4, 5], high: [6, 7, 8] };
const MIN_GAP: Record<HitKind, number> = { low: 0.16, mid: 0.16, high: 0.09 };
const WINDOW = Math.round(0.4 * FPS);

/** `src` plays (or stops, or goes away with null). */
export function setLiveSource(src: LiveSource | null, playing: boolean) {
  if (src !== source) stop();
  source = src;
  const on = !!src && playing;
  useLive.setState({ playing: on && !src?.quiet });
  if (on && !timer) start(src!.analyser);
  else if (!on) stop();
}

function stop() {
  if (!timer) return;
  clearInterval(timer);
  timer = undefined;
  setLive(null);
  listeners.forEach((fn) => fn(null, []));
}

function start(an: AnalyserNode) {
  an.fftSize = 2048;
  an.smoothingTimeConstant = 0;
  const bin = an.context.sampleRate / an.fftSize, nBins = an.frequencyBinCount;
  const range = (e: number[]) => e.map((x) => Math.min(nBins - 1, Math.max(1, Math.floor(x / bin))));
  const lo = range(edges(NB)), slo = range(edges(SPEC));
  const db = new Float32Array(nBins);
  const mean = (a: number, b: number) => {
    const hi = Math.max(b, a + 1);
    let s = 0;
    for (let k = a; k < hi; k++) s += 10 ** (db[k]! / 10);
    return 10 * Math.log10(s / (hi - a) + 1e-20);
  };
  let top = -200, lastAt = performance.now(), clock = 0, first = true;
  const prev: Record<HitKind, number> = { low: 0, mid: 0, high: 0 };
  const flux: Record<HitKind, number[]> = { low: [], mid: [], high: [] };
  const last: Record<HitKind, number> = { low: -1e9, mid: -1e9, high: -1e9 };
  timer = setInterval(() => {
    const now = performance.now(), dt = Math.min(0.2, (now - lastAt) / 1000);
    lastAt = now;
    clock += dt;
    an.getFloatFrequencyData(db);
    const bands = Float32Array.from({ length: NB }, (_, b) => mean(lo[b]!, lo[b + 1]!));
    const spec = Float32Array.from({ length: SPEC }, (_, b) => mean(slo[b]!, slo[b + 1]!));
    // The loudest moment heard so far is 0 dB; it lets go slowly (6 dB a minute), so a quiet start does not stay loud.
    const loud = Math.max(...bands);
    top = loud > top ? loud : top - dt * 0.1;
    for (let b = 0; b < NB; b++) bands[b]! -= top;
    for (let b = 0; b < SPEC; b++) spec[b]! -= top;
    // Hits as in the stored analysis (analysisCore.ts): a rise in a group's level well above its recent rises.
    const hits: HitKind[] = [];
    for (const g of ["low", "mid", "high"] as HitKind[]) {
      const lg = Math.log1p(1000 * GROUPS[g].reduce((s, b) => s + 10 ** (bands[b]! / 10), 0));
      const fl = Math.max(0, lg - prev[g]);
      prev[g] = lg;
      if (first) continue; // nothing to rise from yet
      const recent = flux[g];
      const thr = (recent.reduce((s, v) => s + v, 0) / Math.max(1, recent.length)) * 2.1 + 0.08;
      recent.push(fl);
      if (recent.length > WINDOW) recent.shift();
      if (fl > thr && clock - last[g] >= MIN_GAP[g]) {
        last[g] = clock;
        hits.push(g);
      }
    }
    first = false;
    const frame: LiveFrame = { levels: bands, spec };
    setLive(frame);
    hits.forEach(liveHit);
    listeners.forEach((fn) => fn(frame, hits));
  }, 1000 / FPS);
}
