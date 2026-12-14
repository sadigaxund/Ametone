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
  /** Handles with a cut of their own (moved by hand, or saved with the track): the silence Trim leaves them. */
  cut: { start: boolean; end: boolean };
  /** The range a track was opened with in the editor, and the Trim it had: that Trim shows this range again.
   *  `savedTrim`: the threshold it was saved with, until its cut was compared with it. */
  opened: { trim: string; savedTrim: number | null; start: number; end: number } | null;
  /** Play button shows "pause" (the `.playing` class). */
  playing: boolean;
  /** Play was pressed and nothing is heard yet: the button shows it, and a press stops it. */
  loading: boolean;
  /** Playhead visible. */
  pointer: boolean;
  currentTime: number;
  /** Waiting for the next audio (a new effect rendering, or a seek): the old sound keeps playing meanwhile. */
  waiting: boolean;
  /** Song time up to which audio is already here, ahead of the playhead (the seek bar's tinted part). */
  readyUntil: number;
}

const initial: PreviewState = {
  duration: 0,
  start: 0,
  end: 0,
  silence: { leading: 0, trailing: 0 },
  cut: { start: false, end: false },
  opened: null,
  playing: false,
  loading: false,
  pointer: false,
  currentTime: 0,
  waiting: false,
  readyUntil: 0,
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
