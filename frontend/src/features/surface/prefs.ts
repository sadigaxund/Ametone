// Settings › Display › Surfaces, on this device: how bars, menus and buttons look, and how much darker than needed the
// glass is.
import { create } from "zustand";

export const SURFACES = ["solid", "frosted", "clear", "tint"] as const;
export type Surface = (typeof SURFACES)[number];
interface SurfacePrefs {
  surface: Surface;
  /** 0: as dark as small text needs. 1: nearly solid. */
  dark: number;
}

const KEY = "ametone.surface";
function read(): SurfacePrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<SurfacePrefs>;
    return {
      surface: SURFACES.includes(v.surface as Surface) ? (v.surface as Surface) : "frosted",
      dark: typeof v.dark === "number" && v.dark >= 0 && v.dark <= 1 ? v.dark : 0,
    };
  } catch {
    return { surface: "frosted", dark: 0 };
  }
}

export const useSurface = create<SurfacePrefs>(read);
export function setSurface(patch: Partial<SurfacePrefs>) {
  useSurface.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useSurface.getState()));
  } catch {
    /* storage refused: lasts this session */
  }
}

/** Light can be bent only where the browser takes an SVG filter for what is behind (Chromium), and only a computer draws
 *  it fast enough: phones and tablets get the blur alone. */
export const canBend = typeof navigator !== "undefined" && /Chrom(e|ium)\//.test(navigator.userAgent) && !matchMedia("(pointer: coarse)").matches;

/** What is drawn: Clear Glass without bending is Frosted. */
export const drawn = (s: Surface): Surface => (s === "clear" && !canBend ? "frosted" : s);
