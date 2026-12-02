// The look behind the page (Settings › Display; this device; docs/background-design.md). Rain keeps its own key
// (app/rain.ts).
import { create } from "zustand";

export const FOG_MODES = ["off", "still", "glow", "mist"] as const;
export type FogMode = (typeof FOG_MODES)[number];
export type FogColours = "rain" | "cover";

export interface BackdropPrefs {
  fog: FogMode;
  colours: FogColours;
  breathe: boolean;
  ripples: boolean;
}

const KEY = "ametone.backdrop";
const DEFAULTS: BackdropPrefs = { fog: "mist", colours: "rain", breathe: true, ripples: true };

function read(): BackdropPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<BackdropPrefs>;
    return {
      fog: FOG_MODES.includes(v.fog as FogMode) ? (v.fog as FogMode) : DEFAULTS.fog,
      colours: v.colours === "cover" ? "cover" : "rain",
      breathe: typeof v.breathe === "boolean" ? v.breathe : DEFAULTS.breathe,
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
