import { create } from "zustand";
import type { LibraryItem } from "@/api";

/** `off`, a number of minutes, or `eot` (stop after the current track). */
export type SleepMode = "off" | number | "eot";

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
  showQueue: true,
  expanded: false,
  patch: (p) => set(p),
}));

/** Position lives in its own store: it ticks ~4x/s and only the seek bar and sweep read it. */
export const usePlayerTime = create<{ currentTime: number; duration: number }>(() => ({
  currentTime: 0,
  duration: 0,
}));
