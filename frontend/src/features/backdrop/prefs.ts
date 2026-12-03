// The look behind the page (Settings › Display; this device; docs/background-design.md). Rain keeps its own key
// (app/rain.ts). Since 2026-12-04: a look (Fog, Aurora, Motes, Waves or None) with the fog's style kept separately,
// and Reacts To Music (Off / Gently / Bands) instead of the breathing switch; older saved settings are read over.
import { create } from "zustand";

export const LOOKS = ["fog", "aurora", "motes", "waves", "none"] as const;
export type Look = (typeof LOOKS)[number];
export const FOG_MODES = ["still", "glow", "mist"] as const;
export type FogMode = (typeof FOG_MODES)[number];
export type FogColours = "rain" | "cover";
export type ReactMode = "off" | "gently" | "bands";

export interface BackdropPrefs {
  look: Look;
  fog: FogMode;
  colours: FogColours;
  react: ReactMode;
  ripples: boolean;
}

const KEY = "ametone.backdrop";
const DEFAULTS: BackdropPrefs = { look: "fog", fog: "mist", colours: "rain", react: "gently", ripples: true };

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
    };
  } catch {
    return DEFAULTS;
  }
}

export const useBackdrop = create<BackdropPrefs>(read);

export function setBackdrop(patch: Partial<BackdropPrefs>) {
  useBackdrop.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useBackdrop.getState()));
  } catch {
    /* storage refused: lasts this session */
  }
}
