// The readability layer over your own image (docs/plan.md phase 11, W2): dark behind the content, the image vivid at
// the sides. Drawn small (a distance field per pixel) and stretched to the screen: the fades are smooth anyway.
import type { ImagePrefs } from "./prefs";

export interface Box { x: number; y: number; w: number; h: number }

const W = 240; // canvas width; height follows the screen's shape

/** Distance from (px, py) to a rounded rectangle (centre cx, cy; half sizes hw, hh; radius r); 0 inside. */
function outside(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.max(0, Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r);
}

/** 0..1 along a fade -> 1..0 darkness; `ease` blends a straight fade into a smooth one. */
const fall = (t: number, ease: number) => {
  const u = Math.min(1, Math.max(0, t));
  return 1 - ((1 - ease) * u + ease * u * u * (3 - 2 * u));
};

/** The content's own boxes (Auto): the first card-like boxes under #app-main, a few levels down. */
export function contentBoxes(): Box[] {
  const main = document.getElementById("app-main");
  if (!main) return [];
  const out: Box[] = [];
  const walk = (el: Element, depth: number) => {
    for (const c of Array.from(el.children)) {
      const r = c.getBoundingClientRect();
      if (r.width < 80 || r.height < 24 || r.bottom < 0 || r.top > innerHeight) continue;
      const cs = getComputedStyle(c);
      const bg = cs.backgroundColor;
      const solid = bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)" && !/[,/]\s*0(\.0+)?\)$/.test(bg);
      const framed = parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0;
      if ((solid || framed) || depth >= 5) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
      else walk(c, depth + 1);
    }
  };
  walk(main, 0);
  return out.slice(0, 80);
}

/** Paint the layer into `c` for a screen of vw x vh. */
export function paintReadability(c: HTMLCanvasElement, p: ImagePrefs, vw: number, vh: number, boxes: Box[], tint: [number, number, number]) {
  const H = Math.max(1, Math.round((W * vh) / Math.max(1, vw)));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext("2d");
  if (!x) return;
  const img = x.createImageData(W, H);
  const k = W / vw; // screen px -> canvas px
  const band = p.readability === "band" || p.readability === "both";
  const auto = p.readability === "auto" || p.readability === "both";
  const hw = Math.max(1, (p.bandStart * W) / 2);
  const hh = H / 2;
  const r = p.bandRound * Math.min(hw, hh);
  const bandFade = Math.max(4, W / 2 - hw + r * 0.5);
  const auraFade = 56 * k;
  const bx = boxes.map((b) => ({ cx: (b.x + b.w / 2) * k, cy: (b.y + b.h / 2) * k, hw: (b.w / 2) * k, hh: (b.h / 2) * k }));
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let a = 0;
      if (band) a = fall(outside(i + 0.5, j + 0.5, W / 2, hh, hw, hh, r) / bandFade, p.bandEase);
      if (auto) {
        for (const b of bx) {
          a = Math.max(a, fall(outside(i + 0.5, j + 0.5, b.cx, b.cy, b.hw, b.hh, Math.min(12 * k, b.hw, b.hh)) / auraFade, 0.8));
          if (a >= 1) break;
        }
      }
      const o = (j * W + i) * 4;
      img.data[o] = tint[0]; img.data[o + 1] = tint[1]; img.data[o + 2] = tint[2];
      img.data[o + 3] = Math.round(255 * a * p.bandDark);
    }
  }
  x.putImageData(img, 0, 0);
}

/** The least dim an image needs so rain and ripples still show on it (light images need more). */
export const minDim = (brightness = 0) => Math.max(0, Math.min(0.75, (brightness - 0.3) * 1.1));
