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
  /** A render is in flight (button spinner). */
  loading: boolean;
  /** Playhead visible. */
  pointer: boolean;
  currentTime: number;
  /** A mix is rendering on the server (play-while-rendering, R6). */
  rendering: boolean;
  /** Short label for the render phase ("Rendering preview 35%"), empty when idle. */
  renderLabel: string;
  /** Output seconds the server has written so far; 0 = unknown / fully rendered. */
  renderedSeconds: number;
  /** A seek beyond the rendered part is waiting for the render to finish. */
  pendingSeek: number | null;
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
  rendering: false,
  renderLabel: "",
  renderedSeconds: 0,
  pendingSeek: null,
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
