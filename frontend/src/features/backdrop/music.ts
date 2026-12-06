// The music, as the backdrop looks see it (docs/plan.md 15.8). Each track is analysed once (the server's envelope.py,
// or analyse.ts on the phone for its own files): nine bands 30 times a second, hit times of kicks / lows, snares /
// mids and hats / highs, the tempo and first beat, and a 48-point spectrum. Here that becomes motion, read at the
// player's position each frame: every band between its running floor (follows quiet over ~3 s, drops at once) and its
// peak (forgets over ~4 s), quick up and a short fall; hits are jolts that fade in 0.12 to 0.25 s. Never touches the
// audio itself.
import type { LibraryItem } from "@/api";
import { isPhoneLibrary, serverFetch } from "@/api/server";
import { GUEST, guestPath } from "@/app/guest";
import { getAudio } from "@/features/player/engine";
import { usePlayer } from "@/stores/playerStore";
import { phoneAnalysis } from "./analyse";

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

const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

interface Wire {
  v?: number;
  fps: number;
  levels: string;
  spec?: string;
  spec_n?: number;
  hits: Record<HitKind, number[]>;
  bpm: number;
  phase: number;
}

const cache = new Map<string, Promise<Analysis | null>>();

function load(track: LibraryItem, spectrum: boolean): Promise<Analysis | null> {
  const base = `${track.id}@${track.updated_at}`;
  const full = cache.get(`${base}@1`);
  if (full) return full; // the one with the spectrum serves both
  const key = `${base}@${spectrum ? 1 : 0}`;
  let p = cache.get(key);
  if (!p) {
    // The phone's own files are analysed here: beside a server (negative ids) and in the phone's library without one
    // (every id; it has no server to ask).
    p = track.id < 0 || isPhoneLibrary()
      ? phoneAnalysis(track)
      : serverFetch(`${GUEST ? guestPath(`/api/envelope/${track.id}`) : `/library/${track.id}/envelope`}?v=${encodeURIComponent(track.updated_at || "")}${spectrum ? "&spectrum=1" : ""}`)
          .then((r) => (r.ok ? (r.json() as Promise<Wire>) : null))
          .then((w) => (w?.v === 2 ? { fps: w.fps, levels: unb64(w.levels), spec: w.spec ? unb64(w.spec) : null, specN: w.spec_n ?? 48, hits: w.hits, bpm: w.bpm, phase: w.phase } : null))
          .catch(() => null);
    cache.set(key, p);
    if (cache.size > 12) cache.delete(cache.keys().next().value!);
  }
  return p;
}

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
let current: { key: string; a: Analysis | null; spec: boolean } = { key: "", a: null, spec: false };
let lastT = -1;
const next: Record<HitKind, number> = { low: 0, mid: 0, high: 0 };
const listeners = new Set<(k: HitKind) => void>();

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

let lastStep = 0;

/**
 * Bring the music state up to now. Called each frame by whoever draws with it (the backdrop, the logo); it keeps its
 * own clock, so two callers in one frame step it once. `spectrum`: a look needs the 48-point spectrum (Bars, True
 * Shape); once asked for, it is kept for the track.
 */
export function stepMusic(spectrum = false) {
  const nowMs = performance.now();
  if (nowMs - lastStep < 8 && !(spectrum && !current.spec)) return;
  const dt = lastStep ? Math.min(0.1, (nowMs - lastStep) / 1000) : 0;
  lastStep = nowMs;
  spectrum ||= current.spec;
  const { track, playing } = usePlayer.getState();
  const key = track ? `${track.id}@${track.updated_at}` : "";
  if (current.key !== key || (spectrum && !current.spec)) {
    current = { key, a: current.key === key ? current.a : null, spec: spectrum };
    lastT = -1;
    if (track) void load(track, spectrum).then((a) => { if (current.key === key) current.a = a; });
  }
  const a = current.a;
  const t = track ? getAudio().currentTime : 0;
  music.t = t;
  music.playing = !!(playing && track);
  music.bpm = a?.bpm ?? 0;
  music.beats = music.playing && a?.bpm ? (Math.max(0, t - a.phase) * a.bpm) / 60 : 0;
  let e = 0;
  for (let b = 0; b < NB; b++) {
    const raw = music.playing && a ? 10 ** (at(a, a.levels, NB, t, b) / 20) : 0;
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
  if (a && music.playing) {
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
  const a = current.a;
  if (!music.playing || !a?.spec) {
    for (let b = 0; b < m; b++) st.lv[b]! *= Math.exp(-dt / 0.3);
    return st.lv;
  }
  const n = a.specN, db = new Float32Array(m);
  let loudest = -200;
  for (let b = 0; b < m; b++) {
    const pos = ((b + 0.5) / m) * n - 0.5, j = Math.max(0, Math.min(n - 2, Math.floor(pos))), f = Math.min(1, Math.max(0, pos - j));
    const v = at(a, a.spec, n, music.t, j) * (1 - f) + at(a, a.spec, n, music.t, j + 1) * f;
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
