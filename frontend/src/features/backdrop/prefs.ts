// The look behind the page (Settings › Display; this device; docs/background-design.md, docs/plan.md 15.8). Rain keeps
// its own key (app/rain.ts). Since 2026-12-06: Fog, Aurora, Beams (id "motes", kept for saved settings), Waves, Bars, your image or None; each moving look
// has its own Amount (clouds, curtains, beams, lines, bars) and Reaction (0 = it does not move with the music); older
// saved settings are read over (the fog styles and Reacts To Music are gone; "off" became Reaction 0).
import { create } from "zustand";
import type { WaveKind } from "./looks/waves";

export const LOOKS = ["fog", "fireflies", "aurora", "motes", "waves", "bars", "image", "none"] as const;
export type Look = (typeof LOOKS)[number];
export type Colour = "rain" | "image" | "cover" | "rgb" | "custom";
export const MUSIC_LOOKS = ["fog", "fireflies", "aurora", "motes", "waves", "bars"] as const;
export type MusicLook = (typeof MUSIC_LOOKS)[number];
export const WAVE_KINDS: WaveKind[] = ["eased", "ridgeline", "swell"];

/** Each look's Amount: its range, step and default (Fog has none: it fills the screen). */
export const AMOUNT: Record<MusicLook, { name: string; min: number; max: number; step: number; v: number }> = {
  fog: { name: "", min: 1, max: 1, step: 1, v: 1 },
  fireflies: { name: "Lights", min: 3, max: 6, step: 3, v: 3 },
  aurora: { name: "Curtains", min: 1, max: 6, step: 1, v: 3 },
  motes: { name: "Beams", min: 1, max: 3, step: 1, v: 1 },
  waves: { name: "Lines", min: 6, max: 24, step: 1, v: 14 },
  bars: { name: "Bars", min: 16, max: 96, step: 2, v: 48 },
};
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
  amount: Record<MusicLook, number>;
  /** 0-1 per look: how strongly it moves with the music. */
  reaction: Record<MusicLook, number>;
  /** Aurora: where the curtains sit (0 low, 1 high) and how far apart they stand, 0-1. */
  auroraPosition: number;
  auroraSpread: number;
  waves: WaveKind;
  /** Ridgeline: measured like the bars (one decibel scale), and mirrored (lows at both edges). */
  ridgeTrue: boolean;
  ridgeMirror: boolean;
  barsMirrored: boolean;
  /** How high the tallest bar may reach, a share of the screen height (0.1-0.6). */
  barsHeight: number;
  ripples: boolean;
  image: ImagePrefs;
  /** The one Colour (features/backdrop/accent.ts): accent, logo and backdrop. From the Image applies only with the
   *  image look; From the Cover follows the playing track. */
  accent: Colour;
  /** Custom accent hue, OKLCH degrees. */
  accentHue: number;
}

const KEY = "ametone.backdrop";
const IMAGE_DEFAULTS: ImagePrefs = {
  fit: "fill", focusX: 50, focusY: 50, zoom: 1, blur: 0, dim: 0.2, readability: "band", bandStart: 0.55, bandEase: 0.6, bandRound: 0.3, bandDark: 0.75,
};
const each = <T,>(f: (k: MusicLook) => T) => Object.fromEntries(MUSIC_LOOKS.map((k) => [k, f(k)])) as Record<MusicLook, T>;
const DEFAULTS: BackdropPrefs = {
  look: "fog", amount: each((k) => AMOUNT[k].v), reaction: each(() => 0.7), auroraPosition: 0.5, auroraSpread: 0.5,
  waves: "eased", ridgeTrue: false, ridgeMirror: false, barsMirrored: false, barsHeight: 0.3, ripples: true, image: IMAGE_DEFAULTS, accent: "image", accentHue: 300,
};
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

function read(): BackdropPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, unknown>;
    const oldOff = v.fog === "off";
    return {
      look: LOOKS.includes(v.look as Look) ? (v.look as Look) : oldOff ? "none" : DEFAULTS.look,
      amount: each((k) => {
        // Fireflies was Fog's "Wander" until 2026-12-06: it keeps the count chosen then.
        const saved = v.amount as Record<string, unknown> | undefined;
        const a = AMOUNT[k], n = num(saved?.[k] ?? (k === "fireflies" ? saved?.fog : undefined), a.min, a.max, a.v);
        return a.min + Math.round((n - a.min) / a.step) * a.step;
      }),
      reaction: each((k) => num((v.reaction as Record<string, unknown> | undefined)?.[k] ?? (k === "fireflies" ? (v.reaction as Record<string, unknown> | undefined)?.fog : undefined), 0, 1, v.react === "off" || v.breathe === false ? 0 : 0.7)),
      auroraPosition: num(v.auroraPosition, 0, 1, 0.5),
      auroraSpread: num(v.auroraSpread, 0, 1, 0.5),
      // Until 2026-12-06 the Ridgeline variants were kinds of their own ("ridge-true", "true-mirror", "ridge-mirror").
      waves: WAVE_KINDS.includes(v.waves as WaveKind) ? (v.waves as WaveKind) : String(v.waves).includes("-") ? "ridgeline" : DEFAULTS.waves,
      ridgeTrue: typeof v.ridgeTrue === "boolean" ? v.ridgeTrue : v.waves === "ridge-true" || v.waves === "true-mirror",
      ridgeMirror: typeof v.ridgeMirror === "boolean" ? v.ridgeMirror : v.waves === "true-mirror" || v.waves === "ridge-mirror",
      barsMirrored: v.barsMirrored === true,
      barsHeight: num(v.barsHeight, 0.1, 0.6, 0.3),
      ripples: typeof v.ripples === "boolean" ? v.ripples : DEFAULTS.ripples,
      image: (() => {
        const im = { ...IMAGE_DEFAULTS, ...(typeof v.image === "object" && v.image ? (v.image as Partial<ImagePrefs>) : {}) };
        return im.fit === "fill" || im.fit === "fit" ? im : { ...im, fit: "fill" as const }; // Centre is gone (2026-12-04)
      })(),
      // Before 2026-12-06 the backdrop had its own Colours (Rain Blue or From the Cover): the cover wins where the
      // accent was not set apart (Custom, or From the Image with the image look).
      accent: v.colours === "cover" && v.accent !== "custom" && !(v.accent === "image" && v.look === "image") ? "cover"
        : v.accent === "rain" || v.accent === "image" || v.accent === "custom" || v.accent === "cover" || v.accent === "rgb" ? v.accent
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
