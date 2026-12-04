// Background looks besides fog (mock 6, 2026-12-04): Aurora, Motes (one soft beam wandering and changing angle, B2)
// and Waves. Each draws one frame into a small canvas the browser stretches smoothly (a quarter or half of the screen
// size), so soft edges cost nothing. Kept faint on purpose: cards sit on top and text must read.
import type { Rgb } from "./colours";

export type PatternLook = "glow" | "aurora" | "motes" | "waves";

/** How the music moves the look: a whole pulse (Gently) or lows, mids, highs (Bands); all 0-1. */
export interface React {
  pulse: number;
  bands: [number, number, number];
}

/** Canvas size relative to the screen per look: ribbons and water lines are soft, motes need a little detail. */
export const PATTERN_SCALE: Record<PatternLook, number> = { glow: 0.25, aurora: 0.25, motes: 0.5, waves: 0.5 };

const rgba = (c: Rgb, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

// Glow (the fog that drifts): four soft clouds, the paths, sizes and timings of the CSS version it replaced
// (2026-12-04; four huge animated layers cost the browser a full composite every frame). Sizes in viewport units.
const BLOBS = [
  { c: 0, w: 85, h: 75, x: 35, y: -28, dur: 70, a: 1, path: [[0, 0, 1], [-18, 14, 1.2], [-6, 22, 0.92]], band: 0 },
  { c: 1, w: 75, h: 65, x: -22, y: 48, dur: 95, a: 1, path: [[0, 0, 1.1], [20, -12, 0.88], [32, -4, 1.15]], band: 1 },
  { c: 0, w: 60, h: 55, x: 20, y: 30, dur: 83, a: 0.6, path: [[0, 0, 0.9], [-22, -16, 1.15], [14, -24, 1]], band: 2 },
  { c: 2, w: 55, h: 50, x: 60, y: 55, dur: 110, a: 1, path: [[0, 0, 1], [-26, -10, 1.25], [-40, 6, 0.95]], band: 0 },
] as const;
const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
// The CSS gradient's eased stops (a straight fade from a faint colour shows rings on 8-bit screens).
const STOPS = [[0, 0.28], [0.2, 0.23], [0.45, 0.15], [0.68, 0.07], [0.86, 0.02], [1, 0]] as const;

function glow(x: CanvasRenderingContext2D, w: number, h: number, t: number, c: Rgb[], r: React) {
  x.clearRect(0, 0, w, h);
  const vw = w / 100, vh = h / 100;
  for (const b of BLOBS) {
    const cycle = (t / b.dur) % 2, u = ease(cycle < 1 ? cycle : 2 - cycle) * 2; // alternate, eased, 0..2 over 3 stops
    const i = Math.min(1, Math.floor(u)), f = u - i, p0 = b.path[i]!, p1 = b.path[i + 1]!;
    const dx = (p0[0] + (p1[0] - p0[0]) * f) * vw, dy = (p0[1] + (p1[1] - p0[1]) * f) * vh, sc = p0[2] + (p1[2] - p0[2]) * f;
    const cx = b.x * vw + (b.w * vw) / 2 + dx, cy = b.y * vh + (b.h * vh) / 2 + dy;
    const rx = (b.w * vw * sc) / 2, ry = (b.h * vh * sc) / 2;
    const gain = (0.72 + r.pulse * 0.28) * b.a * (1 + r.bands[b.band]! * 0.45);
    const col = c[b.c % c.length]!;
    x.save();
    x.translate(cx, cy);
    x.scale(1, ry / rx);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [at, a] of STOPS) g.addColorStop(at, rgba(col, a * gain));
    x.fillStyle = g;
    x.fillRect(-rx, -rx, rx * 2, rx * 2);
    x.restore();
  }
}

// Each ribbon is many strokes, wide and faint to narrow: brightest on its centre line, fading smoothly to nothing
// at its edges (owner, 2026-12-04: three passes showed steps). Ribbons drift up and down around their place, slowly.
const AURORA_PASSES = 12;

function aurora(x: CanvasRenderingContext2D, w: number, h: number, t: number, c: Rgb[], r: React) {
  x.clearRect(0, 0, w, h);
  x.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    const lift = r.bands[k]!; // ribbon k swells with band k (lows, mids, highs)
    const drift = Math.sin(t * 0.045 + k * 2.1) * 0.05 + Math.sin(t * 0.017 + k) * 0.03;
    const base = h * (0.28 + k * 0.17 + drift), amp = h * (0.05 + lift * 0.03);
    x.beginPath();
    for (let i = 0; i <= w; i += Math.max(2, w / 90)) {
      const y = base + Math.sin(i / (w * 0.08) + t * 0.4 + k * 2) * amp + Math.sin(i / (w * 0.03) + t * 0.7) * amp * 0.35;
      if (i) x.lineTo(i, y);
      else x.moveTo(i, y);
    }
    // Widths shrink as sqrt, so the summed brightness falls off as a smooth curve (1 - d²) from the centre.
    const full = h * 0.17 * (1 - k * 0.15);
    const a = (0.2 / AURORA_PASSES) * (1 + lift * 0.9 + r.pulse * 0.3);
    x.strokeStyle = rgba(c[k % c.length]!, a);
    for (let n = 0; n < AURORA_PASSES; n++) {
      x.lineWidth = full * Math.sqrt(1 - n / AURORA_PASSES);
      x.stroke();
    }
  }
}

interface Mote {
  x: number;
  y: number;
  s: number;
  v: number;
}
let motes: Mote[] = [];
let motesFor = "";

function motesLook(x: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number, c: Rgb[], r: React) {
  const key = `${w}x${h}`;
  if (motesFor !== key) {
    const n = Math.min(160, Math.round((w * h) / 2400));
    motes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, s: Math.random() * 1.2 + 0.4, v: Math.random() * 0.25 + 0.08 }));
    motesFor = key;
  }
  const [low, mid, high] = r.bands;
  x.clearRect(0, 0, w, h);
  // The beam hangs from a source that drifts slowly along the top; its far end circles (an ellipse seen from the
  // side), so the beam turns and widens a little as it swings towards you (owner, 2026-12-04: calmer than B2).
  const cx = w * (0.5 + Math.sin(t * 0.021) * 0.18 + Math.sin(t * 0.008) * 0.08);
  const turn = t * 0.11, ang = Math.cos(turn) * (0.42 + mid * 0.04), bw = w * 0.07 * (1 + Math.sin(turn) * 0.22 + mid * 0.3);
  x.save();
  x.translate(cx, -h * 0.1);
  x.rotate(ang);
  const g = x.createLinearGradient(-bw, 0, bw, 0);
  const col = c[0]!;
  g.addColorStop(0, rgba(col, 0));
  g.addColorStop(0.5, rgba(col, 0.11 * (1 + r.pulse * 0.5 + high * 0.4)));
  g.addColorStop(1, rgba(col, 0));
  x.fillStyle = g;
  x.fillRect(-bw, 0, bw * 2, h * 1.6);
  x.restore();
  const cos = Math.cos(ang), sin = Math.sin(ang), speed = 11 * (1 + low * 1.2); // dust rises slowly; lows lift it a little
  for (const m of motes) {
    m.y -= m.v * speed * dt;
    m.x += Math.sin(t * 0.4 + m.y / 40) * 2.5 * dt;
    if (m.y < 0) {
      m.y = h;
      m.x = Math.random() * w;
    }
    const dx = (m.x - cx) * cos + (m.y + h * 0.1) * sin;
    const inBeam = Math.max(0, 1 - Math.abs(dx) / bw);
    x.fillStyle = `rgba(210,230,255,${(0.06 + 0.4 * inBeam * (1 + high * 0.6)).toFixed(3)})`;
    x.beginPath();
    x.arc(m.x, m.y, m.s, 0, Math.PI * 2);
    x.fill();
  }
}

function waves(x: CanvasRenderingContext2D, w: number, h: number, t: number, c: Rgb[], r: React) {
  x.clearRect(0, 0, w, h);
  x.lineWidth = Math.max(1, h / 230);
  const col = c[2] ?? c[0]!;
  for (let k = 0; k < 9; k++) {
    const band = r.bands[k < 3 ? 2 : k < 6 ? 1 : 0]!; // top lines: highs; bottom lines: lows
    const base = h * 0.35 + k * h * 0.06, amp = h * (0.013 + k * 0.0026) * (1 + band * 1.5);
    x.beginPath();
    for (let i = 0; i <= w; i += Math.max(2, w / 120)) {
      const y = base + Math.sin(i / (w * 0.11) - t * 0.8 + k) * amp;
      if (i) x.lineTo(i, y);
      else x.moveTo(i, y);
    }
    x.strokeStyle = rgba(col, (0.05 + k * 0.012) * (1 + r.pulse * 0.6));
    x.stroke();
  }
}

/** One frame of `look` at time `t` (seconds), `dt` since the last frame. */
export function drawPattern(look: PatternLook, x: CanvasRenderingContext2D, w: number, h: number, t: number, dt: number, c: Rgb[], r: React) {
  if (look === "glow") glow(x, w, h, t, c, r);
  else if (look === "aurora") aurora(x, w, h, t, c, r);
  else if (look === "motes") motesLook(x, w, h, t, dt, c, r);
  else waves(x, w, h, t, c, r);
}
