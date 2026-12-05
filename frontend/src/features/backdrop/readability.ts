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
      if (r.bottom < 0 || r.top > innerHeight) continue;
      // A row marked for it (a sidebar heading with its action) is backed whole, whatever its size.
      if (c.hasAttribute("data-readable")) { out.push({ x: r.left, y: r.top, w: r.width, h: r.height }); continue; }
      if (r.width < 80 || r.height < 24) {
        // Small text outside any card (sidebar headings like PLAYLISTS, labels): its own box, so it gets a backing too.
        if (r.width >= 16 && r.height >= 10 && ownText(c)) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        continue;
      }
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

const ownText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim() !== "");

/** Gaps up to this many screen px between boxes are filled, so close boxes read as one shape (owner, 2026-12-05). */
const BRIDGE = 28;

/** Smooth minimum of two distances (polynomial): equal to min apart, dips below both where they are within `k`. */
const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** Relative luminance (WCAG) of an sRGB colour. */
export const luminance = ([r, g, b]: readonly number[]) => 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);

/** How bright the screen's picture is (the image as placed, then Dim): the luminance 90% of it stays under. Auto takes
 *  one even darkness from it, enough for the quietest text to read (4.5:1) on the bright parts; measuring per spot
 *  made the surface copy the picture (blotches, halos along its lines; owner, 2026-12-05). */
export interface Luma { bright: number }

export function lumaGrid(img: HTMLImageElement, vw: number, vh: number, place: { x: number; y: number; w: number; h: number }, bg: readonly number[], dim: number): Luma | null {
  const h = Math.max(1, Math.round((W * vh) / Math.max(1, vw)));
  const c = document.createElement("canvas");
  c.width = W; c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return null;
  const k = W / vw;
  x.fillStyle = `rgb(${bg.join(",")})`;
  x.fillRect(0, 0, W, h);
  x.drawImage(img, place.x * k, place.y * k, place.w * k, place.h * k);
  x.fillStyle = `rgba(${bg.join(",")},${dim})`;
  x.fillRect(0, 0, W, h);
  const d = x.getImageData(0, 0, W, h).data;
  const all = new Float32Array(W * h);
  for (let i = 0; i < all.length; i++) all[i] = luminance([d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!]);
  all.sort();
  return { bright: all[Math.floor(all.length * 0.9)] ?? 0 };
}

/** Paint the layer into `c` for a screen of vw x vh. With `luma` and `textLum` (the muted text's luminance), Auto's
 *  darkness behind content is at least what that text needs on the image there, never less than Darkness. */
export function paintReadability(c: HTMLCanvasElement, p: ImagePrefs, vw: number, vh: number, boxes: Box[], tint: [number, number, number], luma?: Luma | null, textLum?: number) {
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
  const bridge = BRIDGE * 2 * k;
  const tintLum = luminance(tint);
  // Darkest background the muted text reads on at 4.5:1 (WCAG AA).
  const maxBg = textLum === undefined ? 1 : Math.max(0, (textLum + 0.05) / 4.5 - 0.05);
  // One darkness for the whole Auto surface: at least Darkness, more when the picture is bright.
  const need = luma && luma.bright > maxBg ? Math.min(0.95, (luma.bright - maxBg) / Math.max(1e-3, luma.bright - tintLum)) : 0;
  const autoDark = Math.max(p.bandDark, need);
  const bx = boxes.map((b) => ({ cx: (b.x + b.w / 2) * k, cy: (b.y + b.h / 2) * k, hw: (b.w / 2) * k, hh: (b.h / 2) * k }));
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let a = 0;
      if (band) a = fall(outside(i + 0.5, j + 0.5, W / 2, hh, hw, hh, r) / bandFade, p.bandEase);
      let dark = p.bandDark;
      if (auto && bx.length) {
        // One distance to all boxes, smoothly joined, so gaps narrower than BRIDGE fill in.
        let d = Infinity;
        for (const b of bx) {
          const e = outside(i + 0.5, j + 0.5, b.cx, b.cy, b.hw, b.hh, Math.min(12 * k, b.hw, b.hh));
          d = d === Infinity ? e : smin(d, e, bridge);
          if (d <= 0) break;
        }
        const autoA = fall(Math.max(0, d) / auraFade, 0.8) * autoDark;
        // Band and Auto together: whichever is darker here.
        if (autoA > a * dark) { a = 1; dark = autoA; }
      }
      const o = (j * W + i) * 4;
      img.data[o] = tint[0]; img.data[o + 1] = tint[1]; img.data[o + 2] = tint[2];
      img.data[o + 3] = Math.round(255 * a * dark);
    }
  }
  x.putImageData(img, 0, 0);
}

/** The least dim an image needs so rain and ripples still show on it (light images need more). */
export const minDim = (brightness = 0) => Math.max(0, Math.min(0.75, (brightness - 0.3) * 1.1));
