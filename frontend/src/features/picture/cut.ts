// Cutting a square out of a picture: Adjust draws it with these numbers and saves the same square (LIB-77).
import type { Fit } from "@/api";
import { MAX_ZOOM, reachableFocus } from "@/features/backdrop/placement";

export const WHOLE_MAX = 1600;
export const START: Fit = { zoom: 1, x: 50, y: 50 };
export const dataUrl = (base64: string) => `data:image/jpeg;base64,${base64}`;

export const loadPicture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => no(new Error("Could not read that image"));
  im.src = src;
});

/** A fit that leaves no gap: the square is always full. */
export function reach(iw: number, ih: number, f: Fit): Fit {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, f.zoom));
  const [x, y] = reachableFocus(1, 1, iw, ih, zoom, f.x, f.y);
  return { zoom, x, y };
}

/** The square in base64 (JPEG), at most `max` px and never larger than what it is cut from. */
export async function cutSquare(full: string, fit: Fit, max: number): Promise<string> {
  const im = await loadPicture(dataUrl(full));
  const f = reach(im.naturalWidth, im.naturalHeight, fit);
  const side = Math.min(im.naturalWidth, im.naturalHeight) / f.zoom;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.max(1, Math.round(Math.min(max, side)));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not cut that image");
  ctx.drawImage(im, (f.x / 100) * im.naturalWidth - side / 2, (f.y / 100) * im.naturalHeight - side / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9).split(",")[1] ?? "";
}
