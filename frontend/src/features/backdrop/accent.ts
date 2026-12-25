// Settings › Display › Colour: Native, Cover, RGB or Custom, for the accent, the logo and the backdrop together. Only
// the hue changes for the accent and logo, so text on them keeps its contrast.
import { usePerformance } from "@/app/performance";
import { useEffect } from "react";
import { create } from "zustand";
import { usePlayer } from "@/stores/playerStore";
import { coverColours, toRgb, type Rgb } from "./colours";
import { useBackdrop } from "./prefs";

/** rgb -> OKLCH hue in degrees. */
export function hueOf([r, g, b]: Rgb): number {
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

/** Three backdrop colours around a hue: Rain Blue's accent, violet and teal, turned with it. */
export const shadesOf = (h: number): Rgb[] => [toRgb(accentColour(h)), toRgb(`oklch(0.6 0.2 ${(h + 42) % 360})`), toRgb(`oklch(0.7 0.12 ${(h + 327) % 360})`)];

/** The colour now: its hue (accent, logo) and the backdrop's three colours. */
export const useColour = create<{ hue: number; palette: Rgb[] | null }>(() => ({ hue: RAIN_BLUE_HUE, palette: null }));

function setHue(h: number) {
  const root = document.documentElement.style, v = h.toFixed(1);
  root.setProperty("--color-primary", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-ring", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-sidebar-badge", `oklch(0.746 0.16 ${v})`);
  root.setProperty("--color-primary-fg", `oklch(0.2 0.04 ${v})`);
}
const clear = () => ACCENT_VARS.forEach((v) => document.documentElement.style.removeProperty(v));

function apply(hue: number | null, palette: Rgb[] | null) {
  if (hue == null) clear();
  else setHue(hue);
  useColour.setState({ hue: hue ?? RAIN_BLUE_HUE, palette: palette ?? shadesOf(hue ?? RAIN_BLUE_HUE) });
}

/** RGB: the whole wheel in 10 minutes at one even speed (steady, never with the music; a music-driven * hue looked choppy). Read from the clock, so every tab and device shows the same hue and a reload goes on from
 *  there. 0.6° a second is too little to see, so it is set once a second (each change restyles the page). */
export const RGB_DEG_PER_S = 360 / 600;
export const rgbHue = (ms = Date.now()) => ((ms / 1000) * RGB_DEG_PER_S) % 360;

/** Dragging the Hue slider recolours the page this often at most: each change restyles all of it. */
const HUE_EVERY_MS = 100;

/** Applies the chosen colour to the whole page (mounted once, in the app shell and the guest page). */
export function useAccent() {
  const still = usePerformance((s) => s.on);
  const accent = useBackdrop((s) => (still && s.accent === "rgb" ? "rain" : s.accent)); // RGB restyles the page every second
  const track = usePlayer((s) => s.track);
  const cover = accent === "cover" && track ? `${track.id}@${track.updated_at}` : "";
  useEffect(() => {
    if (accent === "custom") {
      let last = 0, t = 0;
      const step = () => { t = 0; last = performance.now(); apply(useBackdrop.getState().accentHue, null); };
      step();
      const off = useBackdrop.subscribe((s, was) => {
        if (s.accentHue !== was.accentHue && !t) t = window.setTimeout(step, Math.max(0, last + HUE_EVERY_MS - performance.now()));
      });
      return () => {
        off();
        clearTimeout(t);
        apply(null, null);
      };
    }
    if (accent === "rgb") {
      const step = () => { if (!document.hidden) apply(rgbHue(), null); };
      step();
      const t = setInterval(step, 1000);
      document.addEventListener("visibilitychange", step);
      return () => {
        clearInterval(t);
        document.removeEventListener("visibilitychange", step);
        apply(null, null);
      };
    }
    let live = true;
    const from = (c: Rgb[] | null) => live && (c ? apply(hueOf(c[0]!), c) : apply(null, null)); // colourless: Rain Blue
    if (cover && track) void coverColours(track.id, track.updated_at).then(from);
    else apply(null, null);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cover` stands for the track
  }, [accent, cover]);
}
