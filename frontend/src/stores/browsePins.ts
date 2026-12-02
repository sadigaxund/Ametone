import { create } from "zustand";

/** Legacy key (library.js `ametone.browsePins`): custom metadata keys pinned as Browse-by tabs. */
export const BROWSE_PINS_KEY = "ametone.browsePins";

function load(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(BROWSE_PINS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface PinsState {
  pins: string[];
  toggle: (key: string) => void;
}

export const useBrowsePins = create<PinsState>((set, get) => ({
  pins: load(),
  toggle: (key) => {
    const cur = get().pins;
    const pins = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
    try {
      localStorage.setItem(BROWSE_PINS_KEY, JSON.stringify(pins));
    } catch {
      /* storage unavailable: the pin lasts for this session */
    }
    set({ pins });
  },
}));
