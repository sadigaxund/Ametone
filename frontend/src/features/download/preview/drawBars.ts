// Paints the preview bars, one every STEP px, as high as the loudness there. One colour: heard parts brighter, the
// trimmed-away part in the border colour.
import { HZ, heardAt, type Heard } from "./bars";
import { tokenColor } from "./tokens";

const STEP = 4;
const BAR = 2.5;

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
  /** The mix playing now (or next). */
  current: string | null;
}

/** The canvas at this size in CSS pixels, emptied. */
function cleared(cv: HTMLCanvasElement, width: number, height: number) {
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(width * dpr) || cv.height !== Math.round(height * dpr)) {
    cv.width = Math.round(width * dpr);
    cv.height = Math.round(height * dpr);
  }
  const g = cv.getContext("2d");
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  g?.clearRect(0, 0, width, height);
  return g;
}

/** Quiet bars of made-up heights, while the track is on its way. */
export function drawPlaceholder(cv: HTMLCanvasElement, width: number, height: number) {
  const g = cleared(cv, width, height);
  if (!g) return;
  g.fillStyle = tokenColor("--color-fg");
  g.globalAlpha = 0.14;
  for (let b = 0; b < Math.floor(width / STEP); b++) {
    const h = (0.2 + 0.6 * Math.abs(Math.sin(b * 1.7) * Math.cos(b * 0.31))) * height;
    g.beginPath();
    g.roundRect(b * STEP + (STEP - BAR) / 2, (height - h) / 2, BAR, h, BAR / 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export function drawBars(cv: HTMLCanvasElement, d: DrawInput) {
  const g = cleared(cv, d.width, d.height);
  if (!g) return;
  if (!d.duration || d.width <= 0) return;
  const n = Math.max(1, Math.floor(d.width / STEP));
  const fg = tokenColor("--color-fg"), cut = tokenColor("--color-border");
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
    g.fillStyle = inside ? fg : cut;
    g.globalAlpha = !inside ? 1 : mix ? 0.85 : 0.35; // heard: brighter; not heard yet: quiet
    const x = b * STEP + (STEP - BAR) / 2;
    g.beginPath();
    g.roundRect(x, (d.height - h) / 2, BAR, h, BAR / 2);
    g.fill();
  }
  g.globalAlpha = 1;
}
