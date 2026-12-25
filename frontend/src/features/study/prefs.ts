// Study's settings, on this device: lengths, sound, picture and the daily goal.
import { create } from "zustand";
import { MIXES } from "@/features/ambient/mixes";
import type { PlayOrder } from "@/features/ambient/prefs";

export type SoundKind = "radio" | "playlist" | "ambience" | "none";
export interface Station { id: string; name: string; url: string }

export interface StudyPrefs {
  /** Minutes. */
  focus: number;
  rest: number;
  rounds: number;
  /** Minutes a day. */
  goal: number;
  bell: boolean;
  sound: SoundKind;
  station: Station | null;
  /** Your stations: what Previous and Next go through. */
  stations: Station[];
  playlist: { id: string; name: string } | null;
  mix: string;
  order: PlayOrder;
  /** Seconds each mix plays with All in Turn or Shuffle. */
  every: number;
  picture: string;
}

export const LIMITS = { focus: [5, 120, 5], rest: [1, 60, 1], rounds: [1, 12, 1], goal: [15, 720, 15] } as const;
const KEY = "ametone.study";
const DEFAULTS: StudyPrefs = {
  focus: 25, rest: 5, rounds: 4, goal: 120, bell: true, sound: "ambience", station: null, stations: [], playlist: null,
  mix: "night", order: "one", every: 600, picture: "rain",
};

const station = (s: unknown): s is Station => {
  const x = s as Station | null;
  return !!x && typeof x.id === "string" && typeof x.name === "string" && typeof x.url === "string" && x.url.startsWith("https://");
};

function read(): StudyPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<StudyPrefs>;
    const num = (k: keyof typeof LIMITS) => (typeof v[k] === "number" && Number.isFinite(v[k]) ? Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], v[k])) : DEFAULTS[k]);
    return {
      focus: num("focus"), rest: num("rest"), rounds: num("rounds"), goal: num("goal"),
      bell: v.bell !== false,
      sound: v.sound && ["radio", "playlist", "ambience", "none"].includes(v.sound) ? v.sound : DEFAULTS.sound,
      station: station(v.station) ? v.station : null,
      stations: Array.isArray(v.stations) ? v.stations.filter(station) : [],
      playlist: v.playlist && typeof v.playlist.id === "string" ? v.playlist : null,
      mix: MIXES.some((m) => m.id === v.mix) ? v.mix! : DEFAULTS.mix,
      order: v.order === "turn" || v.order === "shuffle" ? v.order : "one",
      every: typeof v.every === "number" && v.every >= 60 ? v.every : DEFAULTS.every,
      picture: typeof v.picture === "string" ? v.picture : DEFAULTS.picture,
    };
  } catch {
    return DEFAULTS;
  }
}

export const useStudyPrefs = create<StudyPrefs>(read);

export function setStudyPrefs(patch: Partial<StudyPrefs>) {
  useStudyPrefs.setState(patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(useStudyPrefs.getState()));
  } catch {
    /* storage refused: lasts this session */
  }
}

/** One step up or down within the limits. */
export function stepPref(k: keyof typeof LIMITS, dir: 1 | -1) {
  const [min, max, by] = LIMITS[k];
  setStudyPrefs({ [k]: Math.min(max, Math.max(min, useStudyPrefs.getState()[k] + dir * by)) });
}
