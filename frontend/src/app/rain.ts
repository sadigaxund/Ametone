// Rain behind the page (Settings > Display > Rain; this device). Steady by default (user pick 2026-12-02).
import { useSyncExternalStore } from "react";

export const RAIN_LEVELS = ["off", "drizzle", "steady"] as const;
export type RainLevel = (typeof RAIN_LEVELS)[number];

const KEY = "youtify.rain";
const listeners = new Set<() => void>();

function read(): RainLevel {
  try {
    const v = localStorage.getItem(KEY);
    return (RAIN_LEVELS as readonly string[]).includes(v ?? "") ? (v as RainLevel) : "steady";
  } catch {
    return "steady";
  }
}

export function setRain(level: RainLevel) {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    /* storage refused: the choice lasts this session only */
  }
  listeners.forEach((l) => l());
}

export const useRain = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), read, () => "steady" as RainLevel);
