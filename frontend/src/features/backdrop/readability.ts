// The readability layer over your own image (docs/plan.md phase 11, W2): dark behind the content, the image vivid at
// the sides. Drawn small (a distance field per pixel) and stretched to the screen: the fades are smooth anyway.
import { create } from "zustand";
import type { ImagePrefs } from "./prefs";

/** The Darkness this picture would need for grey text in Auto (set by the image layer; a hint under the slider). */
export const useReadFloor = create<{ floor: number }>(() => ({ floor: 0 }));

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
  // Only what can be seen: a box inside a scrolling area (the Browse row's tiles off to the side) counts for its visible
  // part, or not at all (owner, 2026-12-05: hidden tiles darkened a block beside the player card).
  type Clip = { l: number; t: number; r: number; b: number };
  const add = (r: DOMRect, clip: Clip) => {
    const l = Math.max(r.left, clip.l), t = Math.max(r.top, clip.t), rr = Math.min(r.right, clip.r), bb = Math.min(r.bottom, clip.b);
    if (rr - l >= 8 && bb - t >= 8) out.push({ x: l, y: t, w: rr - l, h: bb - t });
  };
  const walk = (el: Element, depth: number, clip: Clip) => {
    for (const c of Array.from(el.children)) {
      const r = c.getBoundingClientRect();
      if (r.bottom < clip.t || r.top > clip.b || r.right < clip.l || r.left > clip.r) continue;
      // A row marked for it (a sidebar heading with its action) is backed whole, whatever its size.
      if (c.hasAttribute("data-readable")) { add(r, clip); continue; }
      if (r.width < 80 || r.height < 24) {
        // Small text outside any card (sidebar headings like PLAYLISTS, labels): its own box, so it gets a backing too.
        if (r.width >= 16 && r.height >= 10 && ownText(c)) add(r, clip);
        continue;
      }
      const cs = getComputedStyle(c);
      const bg = cs.backgroundColor;
      const solid = bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)" && !/[,/]\s*0(\.0+)?\)$/.test(bg);
      const framed = parseFloat(cs.borderTopWidth) > 0 && parseFloat(cs.borderLeftWidth) > 0;
      if ((solid || framed) || depth >= 5) add(r, clip);
      else {
        const clips = cs.overflowX !== "visible" || cs.overflowY !== "visible";
        walk(c, depth + 1, clips ? { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) } : clip);
      }
    }
  };
  walk(main, 0, { l: 0, t: 0, r: innerWidth, b: innerHeight });
  return out.slice(0, 80);
}

const ownText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim() !== "");

/** Stacked boxes this close become one rectangle (owner, 2026-12-05: close rows read as one shape, with straight edges;
 *  a smooth join of each row's rounded box left a wavy edge). Never side by side: that joined the player card with its
 *  neighbour into a block over empty wallpaper. */
const BRIDGE_Y = 28;

function mergeBoxes(boxes: Box[]): Box[] {
  // `f`: how much of the rectangle is real content (its parts' areas), so a merge never wraps much empty space.
  const bs = boxes.map((b) => ({ l: b.x, t: b.y, r: b.x + b.w, b: b.y + b.h, f: b.w * b.h }));
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < bs.length && !changed; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const A = bs[i]!, B = bs[j]!;
        const ox = Math.min(A.r, B.r) - Math.max(A.l, B.l), oy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
        const stacked = ox >= 0.5 * Math.min(A.r - A.l, B.r - B.l) && -oy <= BRIDGE_Y;
        const U = { l: Math.min(A.l, B.l), t: Math.min(A.t, B.t), r: Math.max(A.r, B.r), b: Math.max(A.b, B.b), f: A.f + B.f };
        // Only while the result stays mostly content: a column of rows yes; the list plus the player card beside it no.
        if (stacked && U.f >= 0.7 * (U.r - U.l) * (U.b - U.t)) {
          bs[i] = U;
          bs.splice(j, 1);
          changed = true;
          break;
        }
      }
    }
  }
  return bs.map((b) => ({ x: b.l, y: b.t, w: b.r - b.l, h: b.b - b.t }));
}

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

/** The Darkness Auto would need on this picture for muted text (luminance `textLum`) to read at 4.5:1 on its bright
 *  parts, over a tint of luminance `tintLum`. Only a hint under the slider: a floor took the slider away (owner). */
export function darknessFloor(luma: Luma | null, textLum: number, tintLum: number): number {
  const maxBg = Math.max(0, (textLum + 0.05) / 4.5 - 0.05);
  if (!luma || luma.bright <= maxBg) return 0;
  return Math.min(0.95, (luma.bright - maxBg) / Math.max(1e-3, luma.bright - tintLum));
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
  const autoDark = p.bandDark;
  const bx = mergeBoxes(boxes).map((b) => ({ cx: (b.x + b.w / 2) * k, cy: (b.y + b.h / 2) * k, hw: (b.w / 2) * k, hh: (b.h / 2) * k }));
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      let a = 0;
      if (band) a = fall(outside(i + 0.5, j + 0.5, W / 2, hh, hw, hh, r) / bandFade, p.bandEase);
      let dark = p.bandDark;
      if (auto && bx.length) {
        let d = Infinity;
        for (const b of bx) {
          d = Math.min(d, outside(i + 0.5, j + 0.5, b.cx, b.cy, b.hw, b.hh, Math.min(12 * k, b.hw, b.hh)));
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
