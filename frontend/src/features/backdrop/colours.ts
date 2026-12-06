// The fog's three colours: Rain Blue's, or three taken from the playing track's cover.
import { coverUrl } from "@/api";
import { withParam } from "@/api/server";

export type Rgb = [number, number, number];

/** Rain Blue, a violet and a teal, as the theme draws them (the accent comes from the theme token). */
export function rainColours(): Rgb[] {
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim() || "oklch(0.746 0.16 233)";
  return [toRgb(accent), toRgb("oklch(0.6 0.2 275)"), toRgb("oklch(0.7 0.12 200)")];
}

let probe: CanvasRenderingContext2D | null = null;
/** Any CSS colour as sRGB numbers (a 1px canvas resolves oklch and the rest). */
export function toRgb(css: string): Rgb {
  probe ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!probe) return [56, 189, 248];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
}

const cache = new Map<string, Promise<Rgb[] | null>>();

/** Three colours from a cover: the strongest hue groups, made vivid and mid-light. Null for a grey cover or none. */
// (Not "&rgb=1" pasted on: on the phone a cover is a data: URL or a file, and that broke it: From the Cover was always
// Rain Blue there, 2026-12-06.)
export function coverColours(id: number, updatedAt: string): Promise<Rgb[] | null> {
  // Sampled on a 24 px canvas: the small copy is plenty. Its own URL (`&rgb=1`): a copy the page already showed may sit in
  // the browser's cache without the CORS header, and a canvas cannot read that one.
  const url = withParam(coverUrl(id, updatedAt, 96), "rgb=1");
  let p = cache.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      // The app build loads covers from the server's address: without CORS the canvas is "tainted" and unreadable.
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          resolve(pick(img));
        } catch {
          resolve(null); // unreadable pixels: Rain Blue
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
    cache.set(url, p);
  }
  return p;
}

export function pick(img: HTMLImageElement): Rgb[] | null {
  const c = document.createElement("canvas");
  c.width = c.height = 24;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return null;
  x.drawImage(img, 0, 0, 24, 24);
  const d = x.getImageData(0, 0, 24, 24).data;
  // 12 hue buckets, weighted by saturation x brightness, each keeping its average colour.
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, h: 0 }));
  for (let i = 0; i < d.length; i += 4) {
    const [h, s, v] = hsv(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
    const w = s * v;
    if (w < 0.08) continue;
    const b = buckets[Math.floor(h * 12) % 12]!;
    b.w += w;
    b.h += h * w;
  }
  const top = buckets.filter((b) => b.w > 0).sort((a, b) => b.w - a.w).slice(0, 3);
  if (!top.length || top[0]!.w < 6) return null;
  const hues = top.map((b) => b.h / b.w);
  while (hues.length < 3) hues.push((hues[0]! + 0.08 * hues.length) % 1); // a near neighbour of the main hue
  return hues.map((h) => fromHsl(h, 0.75, 0.55));
}

function hsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), dl = max - min;
  let h = 0;
  if (dl) h = max === r ? ((g - b) / dl) % 6 : max === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
  return [((h / 6) + 1) % 1, max ? dl / max : 0, max];
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}
