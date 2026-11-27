import { create } from "zustand";
import { useConfig } from "@/app/configStore";

/** Observed defaults of the old UI (plan T3): EQ Classical, intensity Low, -16 LUFS, -40 dB. */
export interface EffectsState {
  original: boolean;
  normalize: boolean;
  normalizeI: string;
  eqOn: boolean;
  eqPreset: string;
  enhanceMode: string;
  enhanceIntensity: string;
  trimSilence: boolean;
  silenceThresh: string;
  turbo: boolean;
  fastPreview: boolean;
}

export const TURBO_KEY = "youtify_turbo";
export const FAST_KEY = "youtify_fast_preview";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch {
    /* storage unavailable */
  }
}

export const EFFECT_DEFAULTS: Omit<EffectsState, "turbo" | "fastPreview"> = {
  original: false,
  normalize: true,
  normalizeI: "-16",
  eqOn: false,
  eqPreset: "Classical",
  enhanceMode: "",
  enhanceIntensity: "1.0",
  trimSilence: true,
  silenceThresh: "-40",
};

interface EffectsActions {
  patch: (p: Partial<EffectsState>) => void;
  setTurbo: (on: boolean) => void;
  setFastPreview: (on: boolean) => void;
}

export const useEffects = create<EffectsState & EffectsActions>((set) => ({
  ...EFFECT_DEFAULTS,
  turbo: read(TURBO_KEY) === "1",
  fastPreview: read(FAST_KEY) === "1",
  patch: (p) => set(p),
  setTurbo: (on) => {
    write(TURBO_KEY, on);
    set({ turbo: on });
  },
  setFastPreview: (on) => {
    write(FAST_KEY, on);
    set({ fastPreview: on });
  },
}));

// Server Turbo default applies once /config resolves, only if the user never chose (library.js:1557).
useConfig.subscribe((s, prev) => {
  if (s.config && !prev.config && s.config.turbo_default && read(TURBO_KEY) === null) {
    useEffects.setState({ turbo: true });
  }
});
