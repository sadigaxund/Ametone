// Painting the preview bars: one bar every STEP px, its height the loudness there (Before: the source; After: the
// mix as rendered, the source where not rendered yet), its colour how that part was heard.
import { HZ, heardAt, type Heard } from "./bars";
import { tokenColor } from "./tokens";

const STEP = 4;
const BAR = 2.5;
const EARLIER = ["--color-chart-2", "--color-chart-3", "--color-chart-4", "--color-chart-5"];

export interface DrawInput {
  width: number;
  height: number;
  duration: number;
  start: number;
  end: number;
  orig: Float32Array | null;
  curve: Float32Array | null;
  ref: number;
  heard: Heard[];
  order: string[];
  /** The mix playing now (or next): its heard parts are the primary colour. */
  current: string | null;
}

const isOriginal = (mix: string) => mix.includes('"original":true');

export function drawBars(cv: HTMLCanvasElement, d: DrawInput) {
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(d.width * dpr) || cv.height !== Math.round(d.height * dpr)) {
    cv.width = Math.round(d.width * dpr);
    cv.height = Math.round(d.height * dpr);
  }
  const g = cv.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, d.width, d.height);
  if (!d.duration || d.width <= 0) return;
  const n = Math.max(1, Math.floor(d.width / STEP));
  const earlier = d.order.filter((m) => m !== d.current && !isOriginal(m));
  const colourOf = (mix: string | null, inside: boolean) => {
    if (!inside) return tokenColor("--color-border");
    if (!mix) return tokenColor("--color-muted");
    if (isOriginal(mix)) return tokenColor("--color-fg");
    if (mix === d.current) return tokenColor("--color-primary");
    return tokenColor(EARLIER[Math.max(0, earlier.indexOf(mix)) % EARLIER.length]!);
  };
  const levelAt = (k: number) => {
    const a = d.curve?.[k];
    if (a !== undefined && !Number.isNaN(a)) return a;
    return d.orig?.[k] ?? -120;
  };
  for (let b = 0; b < n; b++) {
    const t0 = (b / n) * d.duration, t1 = ((b + 1) / n) * d.duration;
    let sum = 0, cnt = 0;
    for (let k = Math.floor(t0 * HZ); k < Math.max(Math.floor(t0 * HZ) + 1, Math.floor(t1 * HZ)); k++) {
      sum += levelAt(k);
      cnt++;
    }
    const db = d.orig ? sum / cnt : d.ref - 18;
    const level = Math.max(0, Math.min(100, 90 + (db - d.ref) * 3)) / 100;
    const h = Math.max(2, level * (d.height - 2));
    const mid = (t0 + t1) / 2;
    const mix = heardAt(d.heard, mid), inside = mid >= d.start && mid <= d.end;
    g.fillStyle = colourOf(mix, inside);
    g.globalAlpha = inside && !mix ? 0.4 : 1; // not heard yet: quiet, so the heard part stands out
    const x = b * STEP + (STEP - BAR) / 2;
    g.beginPath();
    g.roundRect(x, (d.height - h) / 2, BAR, h, BAR / 2);
    g.fill();
  }
  g.globalAlpha = 1;
}
