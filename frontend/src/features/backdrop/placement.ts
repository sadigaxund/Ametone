// Where Fill puts your image (docs/plan.md 15.1): scaled to just cover the screen, times the zoom, with the image's
// focus point at the screen's centre as far as the edges allow (the image never leaves a gap).

export interface Placed {
  w: number;
  h: number;
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The image's size and offset in pixels on a W x H screen. */
export function placeImage(W: number, H: number, iw: number, ih: number, zoom: number, fx: number, fy: number): Placed {
  const s = Math.max(W / iw, H / ih) * clamp(zoom, 1, 3);
  const w = iw * s, h = ih * s;
  return { w, h, x: clamp(W / 2 - (fx / 100) * w, W - w, 0), y: clamp(H / 2 - (fy / 100) * h, H - h, 0) };
}

/** The focus point as it can actually be shown (so dragging past an edge does not store a point it cannot reach). */
export function reachableFocus(W: number, H: number, iw: number, ih: number, zoom: number, fx: number, fy: number): [number, number] {
  const p = placeImage(W, H, iw, ih, zoom, fx, fy);
  return [((W / 2 - p.x) / p.w) * 100, ((H / 2 - p.y) / p.h) * 100];
}
