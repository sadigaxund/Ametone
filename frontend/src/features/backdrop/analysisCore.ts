// The music analysis, in the page: the twin of the server's backend/ametone/envelope.py `analyse` (keep the two in
// step). Input: mono audio at 24 kHz. Runs in a worker (analyseWorker.ts) for files on the phone.
export const SR = 24000;
const N = 2048;
const HOP = 560;
const NB = 9;
const SPEC = 48;
const FPS = 30;
const edges = (n: number) => Array.from({ length: n + 1 }, (_, i) => 40 * (12000 / 40) ** (i / n));
const bins = (e: number[]) => e.map((x) => Math.max(1, Math.floor(x / (SR / N))));
const GROUPS: Record<"low" | "mid" | "high", number[]> = { low: [0, 1], mid: [3, 4, 5], high: [6, 7, 8] };
const MIN_GAP = { low: 0.16, mid: 0.16, high: 0.09 } as const;

export interface CoreResult {
  fps: number;
  levels: Uint8Array;
  spec: Uint8Array;
  specN: number;
  hits: { low: number[]; mid: number[]; high: number[] };
  bpm: number;
  phase: number;
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const j = i + k + len / 2, ur = re[i + k]!, ui = im[i + k]!, vr = re[j]! * cr - im[j]! * ci, vi = re[j]! * ci + im[j]! * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[j] = ur - vr;
        im[j] = ui - vi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** The whole of a decoded track at once (files that fit in memory). */
export function analyse(mono: Float32Array): CoreResult {
  const a = new Analyser();
  a.push(mono);
  return a.finish();
}

/**
 * The analysis fed a piece at a time (docs/plan.md 17.3): pieces follow each other without a gap, and the samples
 * a frame still needs wait for the next piece, so the result matches one long array without ever holding it.
 */
export class Analyser {
  private carry = new Float32Array(0);
  private frames = 0;
  private band = new Float32Array(NB * 4096);
  private spec = new Float32Array(SPEC * 4096);
  private readonly win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  private readonly lo = bins(edges(NB));
  private readonly slo = bins(edges(SPEC));
  private readonly re = new Float64Array(N);
  private readonly im = new Float64Array(N);
  private readonly c = new Float64Array(N / 2 + 2);

  push(piece: Float32Array) {
    const buf = new Float32Array(this.carry.length + piece.length);
    buf.set(this.carry);
    buf.set(piece, this.carry.length);
    let off = 0;
    for (; off + N <= buf.length; off += HOP) this.frame(buf, off);
    this.carry = buf.slice(off);
  }

  private frame(mono: Float32Array, off: number) {
    const { re, im, c, win, lo, slo } = this;
    if ((this.frames + 1) * SPEC > this.spec.length) {
      const grow = (a: Float32Array) => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
      this.band = grow(this.band);
      this.spec = grow(this.spec);
    }
    const f = this.frames++;
    for (let i = 0; i < N; i++) {
      re[i] = mono[off + i]! * win[i]!;
      im[i] = 0;
    }
    fft(re, im);
    c[0] = 0;
    for (let k = 0; k <= N / 2; k++) c[k + 1] = c[k]! + re[k]! * re[k]! + im[k]! * im[k]!;
    for (let b = 0; b < NB; b++) this.band[f * NB + b] = (c[Math.max(lo[b + 1]!, lo[b]! + 1)]! - c[lo[b]!]!) / Math.max(1, lo[b + 1]! - lo[b]!);
    for (let b = 0; b < SPEC; b++) {
      const hi = Math.max(slo[b + 1]!, slo[b]! + 1);
      this.spec[f * SPEC + b] = (c[hi]! - c[slo[b]!]!) / (hi - slo[b]!);
    }
  }

  finish(): CoreResult {
    return finish(this.frames, this.band, this.spec);
  }
}

function finish(frames: number, band: Float32Array, spec: Float32Array): CoreResult {
  const fps = SR / HOP, w = Math.round(0.4 * fps), onset = new Float64Array(frames);
  const hits = { low: [] as number[], mid: [] as number[], high: [] as number[] };
  for (const g of ["low", "mid", "high"] as const) {
    const lg = new Float64Array(frames);
    for (let f = 0; f < frames; f++) lg[f] = Math.log1p(1000 * GROUPS[g].reduce((s, b) => s + band[f * NB + b]!, 0));
    const fl = new Float64Array(frames);
    for (let f = 1; f < frames; f++) fl[f] = Math.max(0, lg[f]! - lg[f - 1]!);
    let sum = 0;
    for (let f = 0; f < Math.min(frames, w); f++) sum += fl[f]!; // the window ending at f + w, zero-padded
    let last = -1e9;
    for (let f = 0; f < frames; f++) {
      onset[f]! += fl[f]!;
      if (f + w < frames) sum += fl[f + w]!;
      if (f - w - 1 >= 0) sum -= fl[f - w - 1]!;
      const thr = (sum / (2 * w + 1)) * 2.1 + 0.08;
      if (f > 0 && f < frames - 1 && fl[f]! > thr && fl[f]! >= fl[f - 1]! && fl[f]! >= fl[f + 1]! && (f - last) / fps >= MIN_GAP[g]) {
        hits[g].push(Math.round(((f * HOP + N / 2) / SR) * 1000) / 1000);
        last = f;
      }
    }
  }
  const [bpm, phase] = tempo(onset, fps);
  const n30 = Math.floor((frames / fps) * FPS);
  const grid = (m: Float32Array, width: number) => {
    const db = new Float64Array(n30 * width);
    let max = -Infinity;
    for (let i = 0; i < n30; i++) {
      const x = Math.min(Math.max(0, frames - 1), (i / FPS) * fps), j = Math.floor(x), fr = x - j, j1 = Math.min(frames - 1, j + 1);
      for (let b = 0; b < width; b++) {
        const v = 10 * Math.log10(m[j * width + b]! + 1e-12) * (1 - fr) + 10 * Math.log10(m[j1 * width + b]! + 1e-12) * fr;
        db[i * width + b] = v;
        if (v > max) max = v;
      }
    }
    return Uint8Array.from(db, (v) => Math.min(255, Math.max(0, Math.round((v - max) * 2 + 200))));
  };
  return { fps: FPS, levels: grid(band, NB), spec: grid(spec, SPEC), specN: SPEC, hits, bpm, phase };
}

function tempo(onset: Float64Array, fps: number): [number, number] {
  if (onset.length < fps * 4) return [0, 0];
  const lags: number[] = [], score: number[] = [];
  for (let L = Math.round((60 / 180) * fps); L <= Math.round((60 / 70) * fps); L++) {
    let s = 0;
    for (let f = 0; f + L < onset.length; f++) s += onset[f]! * onset[f + L]!;
    const bpm = (60 * fps) / L;
    lags.push(L);
    score.push(s * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.6) ** 2));
  }
  const i = score.indexOf(Math.max(...score));
  let L = lags[i]!;
  if (i > 0 && i < score.length - 1) {
    const a = score[i - 1]!, b = score[i]!, c = score[i + 1]!, d = a - 2 * b + c;
    if (d < 0) L += (0.5 * (a - c)) / d;
  }
  let best = -1, phase = 0;
  for (let o = 0; o < Math.floor(L); o++) {
    let s = 0;
    for (let p = o; p < onset.length - 1; p += L) s += onset[Math.round(p)]!;
    if (s > best) {
      best = s;
      phase = o / fps;
    }
  }
  return [Math.round(((60 * fps) / L) * 100) / 100, Math.round((phase + N / 2 / SR) * 1000) / 1000];
}
