// The music as the backdrop looks see it, without the page (docs/plan.md 15.8): it runs on the page for the logo and in
// the backdrop's worker for the looks, each with its own copy. Fed a track's analysis (music.ts loads it) and the
// player's position; each frame every band sits between its running floor (follows quiet over ~3 s, drops at once)
// and its peak (forgets over ~4 s), quick up and a short fall; hits are jolts that fade in 0.12 to 0.25 s.

export type HitKind = "low" | "mid" | "high";

export interface Analysis {
  fps: number;
  /** Nine bands per frame, dB under the track's loudest moment in half-dB steps (200 = 0 dB). */
  levels: Uint8Array;
  /** 48 points per frame, the same scale; null when not asked for. */
  spec: Uint8Array | null;
  specN: number;
  hits: Record<HitKind, number[]>;
  bpm: number;
  phase: number;
}

export const NB = 9;
const FALL = [0.1, 0.1, 0.12, 0.16, 0.18, 0.18, 0.15, 0.13, 0.13]; // s: lows fall quickest, so they pump with each kick
const JOLT_FADE: Record<HitKind, number> = { low: 0.2, mid: 0.25, high: 0.12 };

/** What the looks read each frame (all 0-1 unless noted). */
export const music = {
  lvl: new Float32Array(NB),
  /** Overall level, slow (0.6 s). */
  energy: 0,
  jolt: { low: 0, mid: 0, high: 0 } as Record<HitKind, number>,
  playing: false,
  /** Beats since the first beat (0 while nothing plays or the tempo is unknown). */
  beats: 0,
  bpm: 0,
  /** The player's position, seconds. */
  t: 0,
};

const peak = new Float32Array(NB).fill(1e-6);
const floor = new Float32Array(NB).fill(1);
let analysis: Analysis | null = null;
let lastT = -1;
const next: Record<HitKind, number> = { low: 0, mid: 0, high: 0 };
const listeners = new Set<(k: HitKind) => void>();

/** A frame measured as it plays (live.ts): nine bands and 48 points, dB under the loudest moment heard. */
export interface LiveFrame {
  levels: Float32Array;
  spec: Float32Array;
}
let live: LiveFrame | null = null;
let liveT = 0;
/** Live music (Import's preview) takes over from the track while it plays; null gives the track back. */
export function setLive(f: LiveFrame | null) {
  if (!live && f) liveT = 0;
  live = f;
}
export const isLive = () => !!live;
/** A hit heard live. */
export function liveHit(k: HitKind) {
  if (!live) return;
  music.jolt[k] = 1;
  listeners.forEach((fn) => fn(k));
}

/** The track's analysis (null: none yet, or a new track): the hit pointers start over without firing. */
export function setAnalysis(a: Analysis | null) {
  analysis = a;
  lastT = -1;
}
export const currentAnalysis = () => analysis;

/** Called on every hit (kick / low, snare / mid, hat / high) as the player passes it. */
export function onHit(fn: (k: HitKind) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const at = (a: Analysis, data: Uint8Array, width: number, t: number, i: number) => {
  const f = t * a.fps, j = Math.floor(f), m = f - j, frames = data.length / width;
  if (j < 0 || j >= frames - 1) return -200;
  return ((data[j * width + i]! * (1 - m) + data[(j + 1) * width + i]! * m) - 200) / 2;
};

/** First hit index after `t`. */
function seek(list: number[], t: number) {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Advance `dt` seconds with the player at `t` (playing or not). */
export function stepCore(t: number, playing: boolean, dt: number) {
  // Live music has no stored timeline: its clock is its own, and the levels are this frame's.
  if (live) {
    liveT += dt;
    t = liveT;
    playing = true;
  }
  const a = live ? null : analysis;
  music.t = t;
  music.playing = playing;
  music.bpm = a?.bpm ?? 0;
  music.beats = playing && a?.bpm ? (Math.max(0, t - a.phase) * a.bpm) / 60 : 0;
  let e = 0;
  for (let b = 0; b < NB; b++) {
    const raw = live ? 10 ** (live.levels[b]! / 20) : playing && a ? 10 ** (at(a, a.levels, NB, t, b) / 20) : 0;
    peak[b] = Math.max(raw, peak[b]! * Math.exp(-dt / 4), 1e-6);
    floor[b] = raw < floor[b]! ? raw : floor[b]! + (Math.min(raw, peak[b]!) - floor[b]!) * (1 - Math.exp(-dt / 3));
    const span = peak[b]! - floor[b]!;
    const v = raw > 1e-5 && span > peak[b]! * 0.05 ? Math.min(1, Math.max(0, (raw - floor[b]!) / span)) : 0;
    const k = v > music.lvl[b]! ? 1 - Math.exp(-dt / 0.025) : 1 - Math.exp(-dt / FALL[b]!);
    music.lvl[b]! += (v - music.lvl[b]!) * k;
    e += music.lvl[b]! / NB;
  }
  music.energy += (e - music.energy) * (1 - Math.exp(-dt / 0.6));
  // Hits passed since the last frame; a seek (or a new track) moves the pointers without firing.
  if (a && playing) {
    const jump = lastT < 0 || t < lastT || t - lastT > 0.5;
    for (const k of ["low", "mid", "high"] as HitKind[]) {
      const list = a.hits[k] ?? [];
      if (jump) next[k] = seek(list, t);
      else
        while (next[k] < list.length && list[next[k]]! <= t) {
          next[k]++;
          music.jolt[k] = 1;
          listeners.forEach((fn) => fn(k));
        }
    }
    lastT = t;
  }
  for (const k of ["low", "mid", "high"] as HitKind[]) music.jolt[k] *= Math.exp(-dt / JOLT_FADE[k]);
}

/** Lows, mids, highs (bands 0-2, 3-5, 6-8), times `amount`. */
export const band3 = (amount: number): [number, number, number] => {
  const l = music.lvl;
  return [((l[0]! + l[1]! + l[2]!) / 3) * amount, ((l[3]! + l[4]! + l[5]!) / 3) * amount, ((l[6]! + l[7]! + l[8]!) / 3) * amount];
};

/** A spectrum of `m` points, lows to highs, 0-1, on one shared decibel scale (Bars, True Shape). */
export interface SpectrumState {
  lv: Float32Array;
  ceil: number;
}
const RANGE_DB = 50;
const CEIL_FLOOR_DB = -30;
const softTop = (v: number) => 1 - Math.exp(-2.2 * v); // approaches the limit, never reaches it: no flat boxes
export const spectrumState = (): SpectrumState => ({ lv: new Float32Array(0), ceil: -30 });

/**
 * Every point in dB against ONE shared ceiling (the loudest point, rising in 0.05 s and falling over 3 s), tilted
 * +3 dB per octave (0 at 1 kHz), over a 50 dB window, with a soft top. `reaction` (0-1) sets how much of the window
 * the levels swing over.
 */
export function measureSpectrum(st: SpectrumState, m: number, dt: number, reaction: number): Float32Array {
  if (st.lv.length !== m) st.lv = new Float32Array(m);
  const a = analysis;
  if (!music.playing || (!live && !a?.spec)) {
    for (let b = 0; b < m; b++) st.lv[b]! *= Math.exp(-dt / 0.3);
    return st.lv;
  }
  const n = live ? live.spec.length : a!.specN, db = new Float32Array(m);
  const point = (j: number) => (live ? live.spec[j]! : at(a!, a!.spec!, n, music.t, j));
  let loudest = -200;
  for (let b = 0; b < m; b++) {
    const pos = ((b + 0.5) / m) * n - 0.5, j = Math.max(0, Math.min(n - 2, Math.floor(pos))), f = Math.min(1, Math.max(0, pos - j));
    const v = point(j) * (1 - f) + point(j + 1) * f;
    const hz = 40 * (12000 / 40) ** ((b + 0.5) / m);
    db[b] = v + 3 * Math.log2(hz / 1000); // the tilt, as in the mock: highs lifted, lows lowered, 0 at 1 kHz
    loudest = Math.max(loudest, db[b]!);
  }
  // The ceiling follows quieter passages down, but never past 30 dB under the track's loudest moment (0 dB here):
  // in near silence it would sink to the noise and lift every bar to the top (owner, 2026-12-06).
  const aim = Math.max(loudest, CEIL_FLOOR_DB);
  st.ceil += (aim - st.ceil) * (1 - Math.exp(-dt / (aim > st.ceil ? 0.05 : 3)));
  const gain = 0.55 + reaction * 0.6;
  for (let b = 0; b < m; b++) {
    const v = softTop(Math.min(1, Math.max(0, (db[b]! - (st.ceil - RANGE_DB)) / RANGE_DB)) ** 1.8 * gain);
    st.lv[b]! += (v - st.lv[b]!) * (v > st.lv[b]! ? 1 - Math.exp(-dt / 0.02) : 1 - Math.exp(-dt / 0.14));
  }
  return st.lv;
}
