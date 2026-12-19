import { create } from "zustand";
import type { LibraryItem } from "@/api";

/** `off`, a number of minutes, or `eot` (stop after the current track). */
export type SleepMode = "off" | number | "eot";

/** Repeat: stop at the end of the list, start it again, or repeat the current track. */
export type RepeatMode = "off" | "all" | "one";

/** A queued track; `qid` keeps duplicate queue entries distinct (reordering, React keys). */
export interface QueueEntry {
  qid: number;
  track: LibraryItem;
}

export interface PlayerState {
  /** Track loaded in the audio element (null: nothing to show). */
  track: LibraryItem | null;
  playing: boolean;
  /** Audio is buffering after a load or seek. */
  loading: boolean;
  /** The list the track was started from: prev/next and auto-advance step through it. */
  list: LibraryItem[];
  contextLabel: string;
  /** User-curated "Up next" (session only), consumed before the list on forward steps. */
  queue: QueueEntry[];
  sleep: SleepMode;
  /** When a timed sleep ends (ms since epoch), for the countdown; null otherwise. */
  sleepEndsAt: number | null;
  /** "Up next" shown under the player (the queue button toggles it). */
  showQueue: boolean;
  /** Mobile full-screen sheet open. */
  expanded: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Play order: indexes into `list`, fixed when the list starts (a shuffle is shuffled once per pass). */
  order: number[];
  /** Position in `order` of the current track. */
  pos: number;
  /** Tracks heard before the current one, newest last: Previous walks back through it. */
  history: LibraryItem[];
  /** The place in `order` each of them was heard at, the newest last; shorter when the order has changed since. */
  historyPos: number[];
}

const MODES_KEY = "ametone.player.modes";
function readModes(): { shuffle: boolean; repeat: RepeatMode } {
  try {
    const m = JSON.parse(localStorage.getItem(MODES_KEY) || "{}") as { shuffle?: boolean; repeat?: RepeatMode };
    return { shuffle: !!m.shuffle, repeat: m.repeat === "all" || m.repeat === "one" ? m.repeat : "off" };
  } catch {
    return { shuffle: false, repeat: "off" };
  }
}
/** Shuffle and Repeat are remembered on this device; modes.ts puts them off. */
export function saveModes(shuffle: boolean, repeat: RepeatMode) {
  try {
    localStorage.setItem(MODES_KEY, JSON.stringify({ shuffle, repeat }));
  } catch {
    /* private window */
  }
}

interface PlayerActions {
  patch: (p: Partial<PlayerState>) => void;
}

export const usePlayer = create<PlayerState & PlayerActions>((set) => ({
  track: null,
  playing: false,
  loading: false,
  list: [],
  contextLabel: "",
  queue: [],
  sleep: "off",
  sleepEndsAt: null,
  showQueue: false,
  expanded: false,
  ...readModes(),
  order: [],
  pos: 0,
  history: [],
  historyPos: [],
  patch: (p) => set(p),
}));

/** Position lives in its own store: it ticks ~4x/s and only the seek bar and sweep read it. */
export const usePlayerTime = create<{ currentTime: number; duration: number }>(() => ({
  currentTime: 0,
  duration: 0,
}));
