import { useSyncExternalStore } from "react";

// The accent colour as a tiny picture, for parts that take their tint from an image (my-you-eye AmbientBackdrop) when
// there is no image: a list without a cover (Favorites, On This Device, Unresolved, a playlist without a picture) is
// tinted like its icon tile, in the accent, instead of showing no tint at all (owner, 2026-12-06). It follows the accent
// (accent.ts sets --color-primary on <html>).
const read = () => (typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--color-primary").trim());

function subscribe(cb: () => void) {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
  return () => o.disconnect();
}

const swatches = new Map<string, string>();
export function useAccentSwatch(): string {
  const colour = useSyncExternalStore(subscribe, read, () => "");
  if (!colour) return "";
  let url = swatches.get(colour);
  if (!url) {
    url = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${colour}"/></svg>`)}`;
    swatches.set(colour, url);
  }
  return url;
}
