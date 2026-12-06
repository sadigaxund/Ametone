// Rain and ripples in one canvas (2026-12-04; the rain used to be 44 animated elements, each its own layer that the
// browser composited every frame). Streaks fall at a slant and fade at the top; rain landing along the bottom leaves
// thin rings that widen and fade (2.2 s each). Same look as before: counts, speeds, lengths and colours carried over.

const LIFE = 2.2;
const TILT = (8 * Math.PI) / 180; // the streaks' slant
const RGB = "207,226,247"; // oklch(0.9 0.04 240)

/** A fixed, repeatable spread (not Math.random: the same rain on every render and reload). */
const rnd = (i: number, k: number) => ((((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1) + 1) % 1);

interface Drop {
  x: number; // 0-1.1 of the width, where it starts
  len: number; // px
  period: number; // s for the whole fall
  phase: number; // 0-1
  alpha: number;
}
interface Ring {
  x: number;
  y: number;
  life: number;
}

let streak: OffscreenCanvas | null = null;
/** One streak, drawn once: transparent at the top, the rain colour at 16% at the bottom. */
function sprite(): OffscreenCanvas {
  if (streak) return streak;
  streak = new OffscreenCanvas(4, 128);
  const x = streak.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, `rgba(${RGB},0)`);
  g.addColorStop(1, `rgba(${RGB},0.16)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 128);
  return streak;
}

export class Weather {
  private drops: Drop[] = [];
  private rings: Ring[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement | OffscreenCanvas) {}

  /** The canvas's size on screen (CSS pixels) and the device's pixel ratio (told by the page). */
  resize(w: number, h: number, devicePixelRatio: number) {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  /** How many streaks fall (0 = none). */
  setRain(count: number) {
    if (count === this.drops.length) return;
    this.drops = Array.from({ length: count }, (_, i) => ({
      x: rnd(i, 1) * 1.1,
      len: 40 + rnd(i, 2) * 50,
      period: 6 + rnd(i, 3) * 5,
      phase: rnd(i, 4),
      alpha: 0.5 + rnd(i, 5) * 0.5,
    }));
  }

  /**
   * Advance `dt` seconds and draw. `share` (0-1) of the streaks are drawn (the pacer lowers it when frames drop);
   * `ringsPerSecond` new ripples land a second.
   */
  frame(dt: number, share: number, ringsPerSecond: number) {
    const x = this.canvas.getContext("2d");
    if (!x || !this.w) return;
    this.clock += dt;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.clearRect(0, 0, this.w, this.h);
    const img = sprite(), fall = this.h * 1.1 + 90, drift = this.h * 0.12;
    const n = Math.round(this.drops.length * share);
    const cos = Math.cos(TILT), sin = Math.sin(TILT);
    for (let i = 0; i < n; i++) {
      const d = this.drops[i]!;
      const p = (this.clock / d.period + d.phase) % 1;
      const px = d.x * this.w - drift * p, py = -90 + fall * p;
      x.globalAlpha = d.alpha;
      x.setTransform(this.dpr * cos, this.dpr * sin, -this.dpr * sin, this.dpr * cos, px * this.dpr, py * this.dpr);
      x.drawImage(img, 0, 0, 1.5, d.len);
    }
    x.globalAlpha = 1;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (ringsPerSecond && Math.random() < dt * ringsPerSecond)
      this.rings.push({ x: Math.random() * this.w, y: this.h * (0.82 + Math.random() * 0.17), life: 0 });
    this.rings = this.rings.filter((g) => (g.life += dt) < LIFE);
    x.lineWidth = 1;
    for (const g of this.rings) {
      const p = g.life / LIFE, r = 4 + p * 46 * (0.6 + (g.y / this.h) * 0.5);
      for (const [off, al] of [[0, 0.22], [-9, 0.12]] as const) {
        if (r + off <= 0) continue;
        x.beginPath();
        x.ellipse(g.x, g.y, r + off, (r + off) * 0.28, 0, 0, Math.PI * 2);
        x.strokeStyle = `rgba(190,215,240,${(al * (1 - p)).toFixed(3)})`;
        x.stroke();
      }
    }
  }

  clear() {
    this.rings = [];
    this.canvas.getContext("2d")?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
