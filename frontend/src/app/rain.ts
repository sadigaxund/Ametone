// Rain behind the page (Settings > Display > Rain; this device). Steady by default (user pick).
import { useSyncExternalStore } from "react";
import { CUT_OFF, LOW_MEMORY } from "./lowMemory";

export const RAIN_LEVELS = ["off", "drizzle", "steady"] as const;
export type RainLevel = (typeof RAIN_LEVELS)[number];

const KEY = "ametone.rain";
const listeners = new Set<() => void>();

const START: RainLevel = LOW_MEMORY ? "off" : "steady";
let visit: RainLevel | null = CUT_OFF ? "off" : null;

/** Rain for this visit only, never stored (a Shared list's Display, for its guests). */
export function showRain(level: RainLevel) {
  visit = level;
  listeners.forEach((l) => l());
}

function read(): RainLevel {
  if (visit) return visit;
  try {
    const v = localStorage.getItem(KEY);
    return (RAIN_LEVELS as readonly string[]).includes(v ?? "") ? (v as RainLevel) : START;
  } catch {
    return START;
  }
}

/** The rain level now (this visit's, else this device's). */
export const rainLevel = (): RainLevel => read();

export function setRain(level: RainLevel) {
  if (CUT_OFF) visit = null;
  try {
    localStorage.setItem(KEY, level);
  } catch {
    /* storage refused: the choice lasts this session only */
  }
  listeners.forEach((l) => l());
}

export const useRain = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), read, () => "steady" as RainLevel);

/** The Rain chooser: Off, Drizzle, Steady. Ripples has its own switch and works with Steady only. */
export const RAIN_OPTIONS = [
  { value: "off", label: "Off" }, { value: "drizzle", label: "Drizzle" }, { value: "steady", label: "Steady" },
] as const satisfies readonly { value: RainLevel; label: string }[];
/** Ripples show with Steady rain only (an older Drizzle with ripples on shows none). */
export const ripplesOn = (rain: RainLevel, ripples: boolean) => rain === "steady" && ripples;
