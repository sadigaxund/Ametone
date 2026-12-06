// Waves, six kinds (owner, 2026-12-06), 6 to 24 lines, full screen.
// Eased: each line's height follows its band through a spring, and every hit kicks the springs of its lines (kicks
// the bottom third, snares the middle, hats the top), so the bass makes them jump and they settle smoothly.
// Swell: one sea: loudness lifts every line, the lows stretch the waves, each kick sends a crest up and kicks every line.
// Ridgeline: each line is the whole spectrum at one moment (lows left, highs right), the newest at the bottom, live
// every frame; a copy is kept 12 times a second and the kept ridges glide up between copies. True Shape measures the
// ridges like the bars (48 points on one shared decibel scale); Mirrored runs lows to highs to lows.
import { band3, measureSpectrum, music, spectrumState, type HitKind } from "../musicCore";
import { rgba, type LookDrawer, type Scene } from "./common";

export type WaveKind = "eased" | "ridgeline" | "swell";
const RIDGE_HZ = 12;

/** `ridge`: Ridgeline's two switches, read every frame. */
export function wavesLook(kind: WaveKind, ridge: { truth: boolean; mirror: boolean }): LookDrawer {
  const springs: [number, number][] = [];
  const crests: number[] = [];
  const hist: number[][] = [];
  let histT = 0;
  const st = spectrumState();
  const spring = (i: number, target: number, dt: number, w = 11) => {
    const s = (springs[i] ??= [target, 0]);
    // In steps of at most 10 ms: one step past 1/w seconds (a slow frame) would make the spring swing ever wider.
    for (let n = Math.ceil(dt / 0.01), h = dt / Math.max(1, n), k = 0; k < n; k++) {
      s[1] += (w * w * (target - s[0]) - 2 * w * s[1]) * h;
      s[0] += s[1] * h;
    }
    return s[0];
  };
  const isRidge = kind === "ridgeline";
  let shape = "";

  function kick(k: HitKind, n: number, reaction: number) {
    const group = k === "low" ? 0 : k === "mid" ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const g = 2 - Math.min(2, Math.floor((i * 3) / n)); // i = 0 is the top line
      if (kind === "swell" ? group === 0 : g === group) {
        springs[i] ??= [0.3, 0];
        springs[i]![1] += (group === 0 ? 14 : group === 1 ? 9 : 6) * reaction;
      }
    }
  }

  function eased({ x, w, h, t, dt, pal, amount: n, reaction }: Scene) {
    const gapY = (h * 0.9) / (n - 1), loud = Math.min(1, music.energy * reaction * 1.6), now = music.t;
    for (let k = 0; k < n; k++) {
      const bi = 8 - Math.min(8, Math.floor((k * 9) / n)), b = music.lvl[bi]! * reaction, base = h * 0.05 + k * gapY;
      let crest = 0;
      for (const c0 of crests) {
        const d = now - c0 - (n - 1 - k) * 0.035;
        if (d > 0) crest += Math.exp(-d * 5) * (1 - Math.exp(-d * 30));
      }
      const target = kind === "eased" ? 0.3 + b * 1.2 : 0.25 + loud * 1.3 + crest * 0.9 * reaction;
      const amp = gapY * Math.max(0, spring(k, target, dt, k > n * 0.66 ? 13 : 11));
      const len = kind === "swell" ? 0.09 + 0.08 * band3(reaction)[0] : 0.11;
      // Wave length from a landscape width: an upright phone shows a slice of the same sea, not the whole width's
      // waves squeezed three times steeper (owner, 2026-12-06).
      const span = Math.max(w, h * 1.6);
      const ph = (music.playing && music.bpm ? music.beats * Math.PI * 0.5 : t * 0.8) + k * 0.55;
      x.beginPath();
      for (let i = 0; i <= w; i += 4) {
        const y = base + Math.sin(i / (span * len) - ph) * amp + Math.sin(i / (span * 0.047) + ph * 0.5) * amp * 0.2;
        if (i) x.lineTo(i, y);
        else x.moveTo(i, y);
      }
      const bright = kind === "eased" ? b : loud;
      x.strokeStyle = rgba(pal[k % pal.length]!, 0.1 + 0.06 * Math.sin((k / n) * Math.PI) + bright * 0.28 + crest * 0.2 * reaction);
      x.stroke();
    }
  }

  function ridgeline({ x, w, h, dt, pal, bg, amount: n, reaction }: Scene) {
    const { truth, mirror } = ridge;
    if (shape !== `${truth}${mirror}`) {
      shape = `${truth}${mirror}`;
      hist.length = 0; // a switch starts the range over
    }
    // Tall screens (phones): lower ridges that rise more slowly, in proportion to the width; wide screens as before.
    const narrow = Math.min(1, w / h);
    const spec = truth ? Array.from(measureSpectrum(st, 48, dt, reaction)) : Array.from(music.lvl, (v) => v * reaction);
    const live = mirror ? [...spec, ...spec.slice().reverse()] : spec;
    histT += dt * RIDGE_HZ * narrow;
    if (histT >= 1 || hist.length < 2) {
      histT %= 1;
      hist.splice(1, 0, live);
      hist.length = Math.min(hist.length, n + 1);
    }
    hist[0] = live;
    const gapY = (h * 0.78) / n, peak = gapY * 4.5 * narrow;
    for (let k = hist.length - 1; k >= 0; k--) { // oldest (top) first, so newer ridges cover them
      const pos = k === 0 ? 0 : k - 1 + histT, snap = hist[k]!, base = h * 0.92 - pos * gapY, fadeK = Math.max(0, 1 - pos / n);
      const L = snap.length, ys: number[] = [];
      for (let i = 0; i <= w; i += 3) {
        const u = i / w, f = u * (L - 1), j = Math.min(L - 2, Math.floor(f)), m = f - j, e = m * m * (3 - 2 * m);
        const val = snap[j]! * (1 - e) + snap[j + 1]! * e;
        const bell = mirror ? 0.6 + 0.4 * Math.exp(-((u - 0.5) ** 2) / 0.06) : Math.exp(-((u - 0.5) ** 2) / 0.06);
        ys.push(base - val * peak * (0.25 + 0.75 * bell) - Math.sin(u * 40 + k) * 0.6);
      }
      const trace = () => {
        x.beginPath();
        ys.forEach((y, q) => (q ? x.lineTo(q * 3, y) : x.moveTo(0, y)));
      };
      trace();
      x.lineTo(w, h);
      x.lineTo(0, h);
      x.closePath();
      x.fillStyle = rgba(bg, 1);
      x.fill(); // hides the older ridges behind this one
      trace();
      x.strokeStyle = rgba(pal[0]!, 0.12 + 0.45 * fadeK * fadeK); // one colour: a ridge keeps it as it rises
      x.stroke();
    }
  }

  return {
    reset() {
      springs.length = 0;
      hist.length = 0;
    },
    hit(k, { amount, reaction }) {
      if (isRidge) return;
      if (k === "low") {
        crests.push(music.t);
        if (crests.length > 4) crests.shift();
      }
      kick(k, amount, reaction);
    },
    draw(s) {
      s.x.lineWidth = 1.4;
      if (isRidge) ridgeline(s);
      else eased(s);
    },
  };
}
