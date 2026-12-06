// Fog (owner, 2026-12-06: the original mist back): three octaves of value noise, folded by two more noise fields so
// it flows instead of drifting as a block, like a slowly moving height map with no definite shapes. Drawn small
// (128 cells along the screen's long side, the short side in proportion, so a phone held upright is not stretched)
// and scaled up smoothly. The music: the loudness lets it breathe, and each hit lights a patch of it from
// behind, like lightning far away: kicks wide and dim, snares smaller and brighter, flickering as they fade.
import { music, type HitKind } from "../musicCore";
import type { LookDrawer } from "./common";

const LONG = 128;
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

interface Flash { x: number; y: number; r: number; s: number; age: number }

export function fogLook(): LookDrawer {
  let MW = LONG, MH = 80;
  const small = new OffscreenCanvas(MW, MH); // works on the page and in the backdrop's worker
  const sx = small.getContext("2d");
  let img = sx?.createImageData(MW, MH) ?? null;
  let flashes: Flash[] = [];
  let T = 0;
  return {
    hit(k: HitKind, { reaction }) {
      if (k === "high") return;
      const low = k === "low";
      flashes.push({ x: Math.random() * MW, y: Math.random() * MH * 0.8, r: (low ? 0.45 : 0.25) * LONG * 0.8, s: (low ? 0.9 : 1.2) * reaction, age: 0 });
      if (flashes.length > 6) flashes.shift();
    },
    draw({ x, w, h, t, dt, pal, reaction }) {
      if (!sx || !img || w <= 0 || h <= 0) return;
      // The grid follows the screen's shape (a phone upright gets 58 x 128, not 128 x 80 stretched tall).
      const gw = w >= h ? LONG : Math.max(8, Math.round((LONG * w) / h)), gh = w >= h ? Math.max(8, Math.round((LONG * h) / w)) : LONG;
      if (gw !== MW || gh !== MH) {
        MW = small.width = gw;
        MH = small.height = gh;
        img = sx.createImageData(MW, MH);
        flashes = [];
      }
      T = t * 0.012;
      for (const f of flashes) f.age += dt;
      flashes = flashes.filter((f) => f.age < 1.2);
      // A flash rises in 40 ms and fades over about half a second, flickering like distant lightning.
      const lit = flashes.map((f) => ({ ...f, k: f.s * Math.min(1, f.age / 0.04) * Math.exp(-f.age * 4.5) * (0.75 + 0.25 * Math.sin(f.age * 70)), r2: f.r * f.r }));
      const breathe = 1 + Math.min(1, music.energy * 1.6) * 0.5 * reaction;
      const d = img.data, [c0, c1, c2] = [pal[0]!, pal[1 % pal.length]!, pal[2 % pal.length]!];
      for (let y = 0; y < MH; y++) {
        const edge = 0.55 + 0.45 * (1 - (y / MH) * 0.6); // a little thicker toward the top
        for (let xx = 0; xx < MW; xx++) {
          const nx = xx / 52, ny = y / 52;
          const wx = fbm(nx + T * 0.7, ny - T * 0.3), wy = fbm(nx - T * 0.4 + 3.1, ny + T * 0.5 + 8.4);
          const n = fbm(nx + wx * 1.6 + T, ny + wy * 1.6 - T * 0.5);
          const m = sm(0.3, 0.7, wx), q = sm(0.4, 0.8, wy);
          let light = 0;
          for (const f of lit) light += f.k * Math.exp(-((xx - f.x) ** 2 + (y - f.y) ** 2) / f.r2);
          const thick = 0.25 + 0.75 * sm(0.3, 0.85, n);
          // The light shows where the fog is: thick parts glow more.
          const a = thick * 0.15 * edge * breathe * (1 + light * 2.2 * thick);
          const i = (y * MW + xx) * 4, white = Math.min(0.6, light * 0.35);
          for (let k = 0; k < 3; k++) {
            const c = c0[k]! * (1 - m) + c1[k]! * m * (1 - q) + c2[k]! * m * q;
            d[i + k] = c + (255 - c) * white;
          }
          d[i + 3] = Math.min(255, a * 255);
        }
      }
      sx.putImageData(img, 0, 0);
      x.imageSmoothingEnabled = true;
      x.imageSmoothingQuality = "high";
      x.drawImage(small, 0, 0, w, h);
    },
  };
}
