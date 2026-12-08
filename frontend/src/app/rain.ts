// Rain behind the page (Settings > Display > Rain; this device). Steady by default (user pick 2026-12-02).
import { useSyncExternalStore } from "react";

export const RAIN_LEVELS = ["off", "drizzle", "steady"] as const;
export type RainLevel = (typeof RAIN_LEVELS)[number];

const KEY = "ametone.rain";
const listeners = new Set<() => void>();

let visit: RainLevel | null = null;

/** Rain for this visit only, never stored (a Shared list's Display, for its guests). */
export function showRain(level: RainLevel) {
  visit = level;
  listeners.forEach((l) => l());
}

function read(): RainLevel {
  if (visit) return visit;
  try {
    const v = localStorage.getItem(KEY);
    return (RAIN_LEVELS as readonly string[]).includes(v ?? "") ? (v as RainLevel) : "steady";
  } catch {
    return "steady";
  }
}

/** The rain level now (this visit's, else this device's). */
export const rainLevel = (): RainLevel => read();

export function setRain(level: RainLevel) {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    /* storage refused: the choice lasts this session only */
  }
  listeners.forEach((l) => l());
}

export const useRain = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), read, () => "steady" as RainLevel);

/**
 * Rain and Ripples as one chooser (mock R2, owner 2026-12-08: no row of its own for one switch): Off, Drizzle, Steady,
 * and "+ Ripples" = Steady with drops landing along the bottom. Ripples come with Steady only.
 */
export type RainChoice = RainLevel | "ripples";
export const RAIN_CHOICES = [
  { value: "off", label: "Off" }, { value: "drizzle", label: "Drizzle" }, { value: "steady", label: "Steady" }, { value: "ripples", label: "+ Ripples" },
] as const satisfies readonly { value: RainChoice; label: string }[];
export const rainChoice = (rain: RainLevel, ripples: boolean): RainChoice => (rain === "steady" && ripples ? "ripples" : rain);
export const fromRainChoice = (c: RainChoice): { rain: RainLevel; ripples: boolean } =>
  c === "ripples" ? { rain: "steady", ripples: true } : { rain: c, ripples: false };
/** Ripples show with Steady rain only (an older Drizzle with ripples on shows none). */
export const ripplesOn = (rain: RainLevel, ripples: boolean) => rain === "steady" && ripples;
