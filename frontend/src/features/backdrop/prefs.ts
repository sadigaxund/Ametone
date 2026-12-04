// The look behind the page (Settings › Display; this device; docs/background-design.md). Rain keeps its own key
// (app/rain.ts). Since 2026-12-04: a look (Fog, Aurora, Motes, Waves or None) with the fog's style kept separately,
// and Reacts To Music (Off / Gently / Bands) instead of the breathing switch; older saved settings are read over.
import { create } from "zustand";

export const LOOKS = ["fog", "aurora", "motes", "waves", "image", "none"] as const;
export type Look = (typeof LOOKS)[number];
export const FOG_MODES = ["still", "glow", "mist"] as const;
export type FogMode = (typeof FOG_MODES)[number];
export type FogColours = "rain" | "cover";
export type ReactMode = "off" | "gently" | "bands";
export type ImageFit = "fill" | "fit";
export type Readability = "off" | "band" | "auto" | "both";

/** Your own image (docs/plan.md phase 11; the image itself is kept per account on the server). */
export interface ImagePrefs {
  fit: ImageFit;
  /** Fill: the image's point at the screen's centre, 0-100 across and down (kept as a point, so a phone and a wide
   *  screen show the same part as nearly as their shapes allow). Set by Adjust. */
  focusX: number;
  focusY: number;
  /** Fill: 1 = just covering the screen, up to 3. */
  zoom: number;
  /** Pixels at 1920 wide; 0 = sharp. The server makes each strength once. */
  blur: number;
  /** Darkening over the whole image, 0-0.9; never below the image's own minimum (from its brightness). */
  dim: number;
  /** Dark behind the content: a band about the centre, the content's own outlines, or both. */
  readability: Readability;
  /** Band: where the fade starts, as a share of half the screen's width (0 = the centre line, 1 = the edges). */
  bandStart: number;
  /** Band: how eased the fade is (0 = straight, 1 = soft). */
  bandEase: number;
  /** Band: corner radius, 0 = a straight band, 1 = an oval. */
  bandRound: number;
  /** How dark the band and outlines are at their darkest (0-1). */
  bandDark: number;
  /** Before 2026-12-04 the accent lived here; read once into BackdropPrefs.accent. */
  scheme?: "rain" | "image";
}

export interface BackdropPrefs {
  look: Look;
  fog: FogMode;
  colours: FogColours;
  react: ReactMode;
  ripples: boolean;
  image: ImagePrefs;
  /** The highlight colour (features/backdrop/accent.ts): From the Image applies only with the image look. */
  accent: "rain" | "image" | "custom";
  /** Custom accent hue, OKLCH degrees. */
  accentHue: number;
}

const KEY = "ametone.backdrop";
const IMAGE_DEFAULTS: ImagePrefs = {
  fit: "fill", focusX: 50, focusY: 50, zoom: 1, blur: 0, dim: 0.2, readability: "band", bandStart: 0.55, bandEase: 0.6, bandRound: 0.3, bandDark: 0.75,
};
const DEFAULTS: BackdropPrefs = { look: "fog", fog: "mist", colours: "rain", react: "gently", ripples: true, image: IMAGE_DEFAULTS, accent: "image", accentHue: 300 };

function read(): BackdropPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, unknown>;
    const oldOff = v.fog === "off";
    return {
      look: LOOKS.includes(v.look as Look) ? (v.look as Look) : oldOff ? "none" : DEFAULTS.look,
      fog: FOG_MODES.includes(v.fog as FogMode) ? (v.fog as FogMode) : DEFAULTS.fog,
      colours: v.colours === "cover" ? "cover" : "rain",
      react: v.react === "off" || v.react === "gently" || v.react === "bands" ? v.react : v.breathe === false ? "off" : DEFAULTS.react,
      ripples: typeof v.ripples === "boolean" ? v.ripples : DEFAULTS.ripples,
      image: (() => {
        const im = { ...IMAGE_DEFAULTS, ...(typeof v.image === "object" && v.image ? (v.image as Partial<ImagePrefs>) : {}) };
        return im.fit === "fill" || im.fit === "fit" ? im : { ...im, fit: "fill" as const }; // Centre is gone (2026-12-04)
      })(),
      accent: v.accent === "rain" || v.accent === "image" || v.accent === "custom" ? v.accent
        : (v.image as Partial<ImagePrefs> | undefined)?.scheme === "rain" ? "rain" : DEFAULTS.accent,
      accentHue: typeof v.accentHue === "number" ? v.accentHue : DEFAULTS.accentHue,
    };
  } catch {
    return DEFAULTS;
  }
}

export const useBackdrop = create<BackdropPrefs>(read);

/** Change some of the image settings. */
export const setImagePrefs = (patch: Partial<ImagePrefs>) => setBackdrop({ image: { ...useBackdrop.getState().image, ...patch } });

export function setBackdrop(patch: Partial<BackdropPrefs>) {
  useBackdrop.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useBackdrop.getState()));
  } catch {
    /* storage refused: lasts this session */
  }
}
