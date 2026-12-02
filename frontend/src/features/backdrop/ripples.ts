// Ripples: rain landing along the bottom of the page leaves thin rings that widen and fade (2.2 s each).
interface Ring {
  x: number;
  y: number;
  life: number;
}

const LIFE = 2.2;

export class Ripples {
  private rings: Ring[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  /** Advance `dt` seconds; `rate` is new drops a second. */
  frame(dt: number, rate: number) {
    const x = this.canvas.getContext("2d");
    if (!x || !this.w) return;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.clearRect(0, 0, this.w, this.h);
    if (Math.random() < dt * rate) this.rings.push({ x: Math.random() * this.w, y: this.h * (0.82 + Math.random() * 0.17), life: 0 });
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
