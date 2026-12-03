// Mist: three octaves of value noise, folded by two more noise fields so it flows instead of drifting as a block.
// Drawn into a small canvas (128 x 80) that the browser stretches smoothly; the grain layer hides any banding.
import type { Rgb } from "./colours";

export const MIST_W = 128;
export const MIST_H = 80;

const P = new Uint8Array(512);
{
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [p[i], p[j]] = [p[j]!, p[i]!];
  }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255]!;
}

const fade = (t: number) => t * t * (3 - 2 * t);
function vn(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const a = P[(P[xi & 255]! + yi) & 511]!, b = P[(P[(xi + 1) & 255]! + yi) & 511]!;
  const c = P[(P[xi & 255]! + yi + 1) & 511]!, d = P[(P[(xi + 1) & 255]! + yi + 1) & 511]!;
  const u = fade(xf), v = fade(yf);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) / 255;
}
const fbm = (x: number, y: number) => vn(x, y) * 0.55 + vn(x * 2.1 + 5.2, y * 2.1 + 1.3) * 0.3 + vn(x * 4.3 + 9.1, y * 4.3 + 7.7) * 0.15;
const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * One frame at time `t` seconds, in colours `c`, brightened by `pulse` (0-1); with `bands` (lows, mids, highs) each
 * colour's part of the mist brightens with its own band instead.
 */
export function drawMist(ctx: CanvasRenderingContext2D, img: ImageData, t: number, c: Rgb[], pulse: number, bands?: [number, number, number]) {
  const T = t * 0.012, d = img.data, gain = 1 + pulse * 0.6;
  const [c0, c1, c2] = c as [Rgb, Rgb, Rgb];
  for (let y = 0; y < MIST_H; y++) {
    const edge = 0.55 + 0.45 * (1 - (y / MIST_H) * 0.6); // a little thicker toward the top
    for (let x = 0; x < MIST_W; x++) {
      const nx = x / 52, ny = y / 52;
      const wx = fbm(nx + T * 0.7, ny - T * 0.3), wy = fbm(nx - T * 0.4 + 3.1, ny + T * 0.5 + 8.4);
      const n = fbm(nx + wx * 1.6 + T, ny + wy * 1.6 - T * 0.5);
      const m = sm(0.3, 0.7, wx), q = sm(0.4, 0.8, wy);
      const g = bands ? 1 + 0.7 * (bands[0] * (1 - m) + bands[1] * m * (1 - q) + bands[2] * m * q) : gain;
      const a = (0.25 + 0.75 * sm(0.3, 0.85, n)) * 0.15 * edge * g; // times the layer's 0.8 opacity: the mock's 0.12
      const i = (y * MIST_W + x) * 4;
      for (let k = 0; k < 3; k++) d[i + k] = c0[k]! * (1 - m) + c1[k]! * m * (1 - q) + c2[k]! * m * q;
      d[i + 3] = Math.min(255, a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}
