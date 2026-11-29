import { create } from "zustand";

export interface SilenceOffsets {
  leading: number;
  trailing: number;
}

export interface PreviewState {
  /** Source duration in seconds (videoDuration). */
  duration: number;
  /** Export range (the two thumbs). */
  start: number;
  end: number;
  silence: SilenceOffsets;
  /** Play button shows "pause" (the `.playing` class). */
  playing: boolean;
  /** A mix is loading (the play button ignores clicks; it never shows a spinner). */
  loading: boolean;
  /** Playhead visible. */
  pointer: boolean;
  currentTime: number;
  /** Waiting for the next audio (a new effect rendering, or a seek): the old sound keeps playing meanwhile. */
  waiting: boolean;
  /** Song time up to which audio is already here, ahead of the playhead (the seek bar's tinted part). */
  readyUntil: number;
  /** What was heard where: one span per stretch played with one mix; `mix` indexes the colours. */
  heard: HeardSpan[];
}

export interface HeardSpan {
  from: number;
  to: number;
  mix: number;
}

const initial: PreviewState = {
  duration: 0,
  start: 0,
  end: 0,
  silence: { leading: 0, trailing: 0 },
  playing: false,
  loading: false,
  pointer: false,
  currentTime: 0,
  waiting: false,
  readyUntil: 0,
  heard: [],
};

interface PreviewActions {
  patch: (p: Partial<PreviewState>) => void;
  reset: () => void;
}

export const usePreview = create<PreviewState & PreviewActions>((set) => ({
  ...initial,
  patch: (p) => set(p),
  reset: () => set(initial),
}));
