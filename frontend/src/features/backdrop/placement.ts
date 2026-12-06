// Where Fill puts your image (docs/plan.md 15.1): scaled to just cover the screen, times the zoom, with the image's
// focus point at the screen's centre as far as the edges allow. Zoom goes below 1 down to the whole image in view
// (owner, 2026-12-06); then the image stays on screen and the gap shows a blurred copy of it (ImageLayer).

export interface Placed {
  w: number;
  h: number;
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const MAX_ZOOM = 3;

/** The smallest zoom: the whole image on screen. */
export const minZoom = (W: number, H: number, iw: number, ih: number) => Math.min(1, Math.min(W / iw, H / ih) / Math.max(W / iw, H / ih));

/** The image's size and offset in pixels on a W x H screen. */
export function placeImage(W: number, H: number, iw: number, ih: number, zoom: number, fx: number, fy: number): Placed {
  const s = Math.max(W / iw, H / ih) * clamp(zoom, minZoom(W, H, iw, ih), MAX_ZOOM);
  const w = iw * s, h = ih * s;
  // Larger than the screen: no gap at the edges. Smaller: never off the screen.
  const x = clamp(W / 2 - (fx / 100) * w, Math.min(0, W - w), Math.max(0, W - w));
  const y = clamp(H / 2 - (fy / 100) * h, Math.min(0, H - h), Math.max(0, H - h));
  return { w, h, x, y };
}

/** The focus point as it can actually be shown (so dragging past an edge does not store a point it cannot reach). */
export function reachableFocus(W: number, H: number, iw: number, ih: number, zoom: number, fx: number, fy: number): [number, number] {
  const p = placeImage(W, H, iw, ih, zoom, fx, fy);
  return [((W / 2 - p.x) / p.w) * 100, ((H / 2 - p.y) / p.h) * 100];
}
