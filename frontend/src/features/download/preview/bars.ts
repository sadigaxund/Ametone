// The preview's bars (layout A, approved 2026-12-03): loudness over song time, and which effects each part was
// heard with. "Before" is the source, measured once on the server (GET /preview/envelope, dBFS every 50 ms, full
// band). "After" is measured here from the very audio the preview plays: each decoded 2 s segment of a mix is
// measured as it arrives, so the bars show what the effects really do; parts not rendered yet show the source.
import { create } from "zustand";
import type { Mix } from "./segments";

export const HZ = 20;
const MAX_HEARD = 400;

export interface Heard {
  from: number;
  to: number;
  mix: string;
}

interface BarsState {
  /** Source dBFS every 1/HZ s (null until loaded). */
  orig: Float32Array | null;
  /** The loud level of the source (95th percentile, dBFS): both drawings are scaled to it. */
  ref: number;
  /** Per mix id: dBFS every 1/HZ s of song time, NaN where not rendered yet. */
  after: Map<string, Float32Array>;
  heard: Heard[];
  /** Mix ids in the order first heard (their colour). */
  order: string[];
  /** Bumped on every change (the canvas redraws). */
  v: number;
}

export const useBars = create<BarsState>(() => ({ orig: null, ref: -14, after: new Map(), heard: [], order: [], v: 0 }));
const bump = () => useBars.setState((s) => ({ v: s.v + 1 }));

export function setSource(db: number[] | null) {
  if (!db) return useBars.setState({ orig: null, after: new Map(), heard: [], order: [], v: 0 });
  const orig = Float32Array.from(db);
  const audible = db.filter((d) => d > -90).sort((a, b) => a - b);
  const ref = audible.length ? audible[Math.floor(audible.length * 0.95)]! : -14;
  useBars.setState({ orig, ref, after: new Map(), heard: [], order: [] });
  bump();
}

export function resetBars() {
  useBars.setState({ after: new Map(), heard: [], order: [] });
  bump();
}

/** Measure one decoded segment of `mix` into its After curve (mix time -> song time through the speed). */
export function measureSegment(mix: Mix, i: number, buf: AudioBuffer) {
  const { orig } = useBars.getState();
  if (!orig) return;
  const eff = mix.info.eff || 1;
  const seg = mix.info.segment_seconds;
  const win = Math.max(1, Math.round(buf.sampleRate / HZ));
  const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
  const n = Math.ceil(buf.length / win);
  const db = new Float32Array(n);
  for (let w = 0; w < n; w++) {
    let sum = 0;
    const a = w * win, b = Math.min(buf.length, a + win);
    for (let k = a; k < b; k++) {
      let m = 0;
      for (const ch of chans) m += ch[k]!;
      m /= chans.length;
      sum += m * m;
    }
    db[w] = sum > 0 ? Math.max(-120, 10 * Math.log10(sum / Math.max(1, b - a))) : -120;
  }
  let curve = useBars.getState().after.get(mix.id);
  if (!curve) {
    curve = new Float32Array(orig.length).fill(NaN);
    useBars.getState().after.set(mix.id, curve);
  }
  const k0 = Math.ceil(i * seg * eff * HZ), k1 = Math.min(curve.length, Math.ceil((i + 1) * seg * eff * HZ));
  for (let k = k0; k < k1; k++) {
    const w = Math.floor((k / HZ / eff - i * seg) * HZ);
    if (w >= 0 && w < n) curve[k] = db[w]!;
  }
  bump();
}

/** The playhead moved while `mix` was heard: extend or start a heard stretch. */
export function noteHeard(t: number, mix: string | null, playing: boolean) {
  if (!playing || !mix) return;
  const s = useBars.getState();
  const last = s.heard[s.heard.length - 1];
  if (last && last.mix === mix && t >= last.to && t - last.to < 0.5) {
    last.to = t;
  } else {
    // A new stretch replaces whatever it overlaps: the bars show the latest way each part was heard.
    s.heard.push({ from: t, to: t, mix });
    if (s.heard.length > MAX_HEARD) s.heard.shift();
    if (!s.order.includes(mix)) s.order.push(mix);
  }
  bump();
}

/** The mix that part `t` (song seconds) was last heard with, if any. */
export function heardAt(heard: Heard[], t: number): string | null {
  for (let j = heard.length - 1; j >= 0; j--) {
    const h = heard[j]!;
    if (t >= h.from && t <= h.to) return h.mix;
  }
  return null;
}
