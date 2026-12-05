// The app's highlight colour (Settings › Display › Accent; owner, 2026-12-04): Rain Blue, the hue of your
// background image, or a hue you pick. Only the hue changes: lightness and strength stay ours, so text on the accent
// and the effects keep their contrast whatever is chosen. This device only, like the rest of Display.
import { useEffect } from "react";
import { pick, type Rgb } from "./colours";
import { imageUrl, useImageInfo } from "./deviceImage";
import { useBackdrop } from "./prefs";

/** rgb -> OKLCH hue in degrees. */
function hueOf([r, g, b]: Rgb): number {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360;
}

const ACCENT_VARS = ["--color-primary", "--color-ring", "--color-sidebar-badge", "--color-primary-fg"];

/** The accent for a hue (lightness and strength ours, as for the whole page). Rain Blue is hue 233 (styles/theme.css). */
export const accentColour = (h: number) => `oklch(0.746 0.16 ${h.toFixed(1)})`;
export const RAIN_BLUE_HUE = 233;

function setHue(h: number) {
  const root = document.documentElement.style, v = h.toFixed(1);
  root.setProperty("--color-primary", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-ring", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-sidebar-badge", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-primary-fg", `oklch(0.2 0.04 ${v})`);
}
const clear = () => ACCENT_VARS.forEach((v) => document.documentElement.style.removeProperty(v));

/** Applies the chosen accent to the whole page (mounted once, in the app shell). */
export function useAccent() {
  const look = useBackdrop((s) => s.look);
  const accent = useBackdrop((s) => s.accent);
  const hue = useBackdrop((s) => s.accentHue);
  const fromImage = accent === "image" && look === "image";
  const img = useImageInfo();
  useEffect(() => {
    if (accent === "custom") {
      setHue(hue);
      return clear;
    }
    if (!fromImage || !img.has) return clear;
    let live = true;
    const el = new Image();
    el.onload = () => {
      if (!live) return;
      let c: Rgb[] | null;
      try { c = pick(el); } catch { c = null; }
      if (c) setHue(hueOf(c[0]!));
      else clear(); // a colourless picture keeps Rain Blue
    };
    void imageUrl(0).then((u) => { if (live && u) el.src = u; });
    return () => { live = false; clear(); };
  }, [accent, hue, fromImage, img.has, img.v]);
}
