import { create } from "zustand";

/** The five tabs of the effects card (layout A). Each can be switched off without losing its settings. */
export type FxGroup = "tone" | "enhance" | "space" | "speed" | "output";
export const FX_GROUPS: FxGroup[] = ["tone", "enhance", "space", "speed", "output"];

/** Every effect control. Numbers are in the units the controls show (dB, %, ms, x, semitones, s). */
export interface EffectsState {
  original: boolean;
  groupOn: Record<FxGroup, boolean>;
  // Tone: five EQ bands in dB; eqProfile names the profile that last set them ("" = none).
  eqProfile: string;
  eqLow: number;
  eqLowmid: number;
  eqMid: number;
  eqPresence: number;
  eqHigh: number;
  sub: number;
  air: number;
  // Enhance
  enhanceMode: string;
  enhanceIntensity: string;
  denoise: boolean;
  deess: boolean;
  // Space
  reverb: string;
  reverbWet: number;
  echoMs: number;
  echoRepeats: number;
  distance: number;
  width: number;
  rotate: number;
  hp3d: boolean;
  crossfeed: boolean;
  // Speed. speedPick: the Quick Speed (or Look) that last set it; the Speed slider resets to it.
  speed: number;
  speedPick: number;
  tempo: number;
  key: number;
  // Output
  normalize: boolean;
  normalizeI: string;
  trimSilence: boolean;
  silenceThresh: string;
  fadeIn: number;
  fadeOut: number;
  balance: number;
  mono: boolean;
}

/** Defaults: everything off except the old UI's observed ones (plan T3): -16 LUFS loudness, -40 dB trim. */
export const EFFECT_DEFAULTS: EffectsState = {
  original: false,
  groupOn: { tone: true, enhance: true, space: true, speed: true, output: true },
  eqProfile: "",
  eqLow: 0,
  eqLowmid: 0,
  eqMid: 0,
  eqPresence: 0,
  eqHigh: 0,
  sub: 0,
  air: 0,
  enhanceMode: "",
  enhanceIntensity: "1.0",
  denoise: false,
  deess: false,
  reverb: "",
  reverbWet: 30,
  echoMs: 0,
  echoRepeats: 40,
  distance: 0,
  width: 100,
  rotate: 0,
  hp3d: false,
  crossfeed: false,
  speed: 1,
  speedPick: 1,
  tempo: 1,
  key: 0,
  normalize: true,
  normalizeI: "-16",
  trimSilence: true,
  silenceThresh: "-40",
  fadeIn: 0,
  fadeOut: 0,
  balance: 0,
  mono: false,
};

/** Values each group resets to when its effects are cleared (an x on an active pill). */
export type LookValues = Partial<Omit<EffectsState, "groupOn" | "original">>;

/** One-click combinations (approved in the effects lab). Applying one resets the other style effects first. */
export const LOOKS: { name: string; values: LookValues }[] = [
  { name: "Slowed + Reverb", values: { speed: 0.85, reverb: "hall", reverbWet: 45 } },
  { name: "Nightcore", values: { speed: 1.25, eqHigh: 3 } },
  { name: "8D Audio", values: { rotate: 0.125, hp3d: true, reverb: "room", reverbWet: 25 } },
  { name: "Concert", values: { width: 150, reverb: "hall", reverbWet: 35, eqLow: 2 } },
  { name: "Another Room", values: { distance: 85, reverb: "room", reverbWet: 40, width: 40 } },
  { name: "Underwater", values: { distance: 95, reverb: "hall", reverbWet: 35, rotate: 0.08 } },
];

/** The style controls a look sets (Output and Enhance are left alone). */
export const STYLE_KEYS = [
  "eqProfile", "eqLow", "eqLowmid", "eqMid", "eqPresence", "eqHigh", "sub", "air",
  "reverb", "reverbWet", "echoMs", "echoRepeats", "distance", "width", "rotate", "hp3d", "crossfeed",
  "speed", "tempo", "key",
] as const;

/** Every setting a saved Look keeps (all tabs, Output included). */
export const ALL_KEYS = (Object.keys(EFFECT_DEFAULTS) as (keyof EffectsState)[]).filter(
  (k) => k !== "groupOn" && k !== "original" && k !== "speedPick",
) as (keyof LookValues)[];

interface EffectsActions {
  patch: (p: Partial<EffectsState>) => void;
  setGroupOn: (g: FxGroup, on: boolean) => void;
  /** Reset `keys` (default: the style keys built-in Looks set) to their defaults, then apply `values`. */
  applyLook: (values: LookValues, keys?: readonly (keyof LookValues)[]) => void;
}

export const useEffects = create<EffectsState & EffectsActions>((set) => ({
  ...EFFECT_DEFAULTS,
  patch: (p) => set(p),
  setGroupOn: (g, on) => set((s) => ({ groupOn: { ...s.groupOn, [g]: on } })),
  applyLook: (values, keys = STYLE_KEYS) =>
    set(() => {
      const reset = Object.fromEntries(keys.map((k) => [k, EFFECT_DEFAULTS[k]])) as LookValues;
      return { ...reset, ...values, speedPick: values.speed ?? 1, original: false, groupOn: { ...EFFECT_DEFAULTS.groupOn } };
    }),
}));
