// Background Sound settings (Settings › Ambience; this device). Off by default.
import { create } from "zustand";
import { MIXES } from "./mixes";

export type PlayOrder = "one" | "turn" | "shuffle";
export type DoneSound = "off" | "tap";

export interface AmbientPrefs {
  on: boolean;
  volume: number;
  mix: string;
  order: PlayOrder;
  /** Seconds each mix plays with All in Turn or Shuffle. */
  every: number;
  /** Seconds without input before the sound fades out; 0 = never. */
  idle: number;
  /** The sound when a download finishes (done.ts). */
  doneSound: DoneSound;
}

const KEY = "ametone.ambient";
const DEFAULTS: AmbientPrefs = { on: false, volume: 0.6, mix: "night", order: "one", every: 600, idle: 3600, doneSound: "tap" };

function read(): AmbientPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<AmbientPrefs>;
    const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d);
    return {
      on: v.on === true,
      volume: Math.min(1, num(v.volume, DEFAULTS.volume)),
      mix: MIXES.some((m) => m.id === v.mix) ? (v.mix as string) : DEFAULTS.mix,
      order: v.order === "turn" || v.order === "shuffle" ? v.order : "one",
      every: num(v.every, DEFAULTS.every) || DEFAULTS.every,
      idle: num(v.idle, DEFAULTS.idle),
      doneSound: v.doneSound === "off" ? "off" : "tap",
    };
  } catch {
    return DEFAULTS;
  }
}

export const useAmbientPrefs = create<AmbientPrefs>(read);

export function setAmbientPrefs(patch: Partial<AmbientPrefs>) {
  useAmbientPrefs.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useAmbientPrefs.getState()));
  } catch {
    /* storage refused: lasts this session */
  }
}
