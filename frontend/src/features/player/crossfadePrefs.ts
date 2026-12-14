// Crossfade (Settings › Playback, owner 2026-12-09, mock C): Off or 2, 5, 8 or 12 seconds; this device only.
import { create } from "zustand";

export const CROSSFADE_CHOICES = [0, 2, 5, 8, 12] as const;
const KEY = "ametone.crossfade";

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (CROSSFADE_CHOICES as readonly number[]).includes(v) ? v : 0;
  } catch {
    return 0;
  }
}

/** Seconds the next track fades in over the end of this one; 0 = off (playback exactly as without it). */
export const useCrossfade = create<{ seconds: number }>(() => ({ seconds: read() }));

export function setCrossfade(seconds: number) {
  useCrossfade.setState({ seconds });
  try {
    localStorage.setItem(KEY, String(seconds));
  } catch {
    /* this session only */
  }
}
