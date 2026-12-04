// The single global library <audio> element. Plain TS, no React:
// it keeps playing across view switches because nothing here is tied to a component.
import { audioUrl, type LibraryItem } from "@/api";
import { streamCompact } from "@/features/offline/streaming";
import { beginListen } from "./listen";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";

let audio: HTMLAudioElement | null = null;

export function getAudio(): HTMLAudioElement {
  audio ??= new Audio();
  return audio;
}

/** Track whose play has not been counted yet (`playStatsArmed`). */
let armedStatId: number | null = null;
export const getArmedStatId = () => armedStatId;
export const disarmStat = () => {
  armedStatId = null;
};

/**
 * Point the element at a track. `autoplay` mirrors `playById`; `startAt` is the resume position
 * (resume restores paused and does not arm the play count).
 */
export function loadTrack(track: LibraryItem, opts: { autoplay: boolean; startAt?: number }) {
  const el = getAudio();
  armedStatId = opts.autoplay ? track.id : null;
  usePlayer.getState().patch({ track, loading: true });
  usePlayerTime.setState({ currentTime: 0, duration: 0 });
  const compact = streamCompact();
  beginListen(track, compact);
  const url = audioUrl(track);
  // A file on this phone (docs/plan.md 9c) has no server query to add the Compact choice to.
  el.src = compact && url.includes("?") ? `${url}&q=compact` : url;
  if (opts.startAt) {
    const startAt = opts.startAt;
    el.addEventListener(
      "loadedmetadata",
      () => {
        try {
          el.currentTime = Math.min(startAt, Math.max(0, (el.duration || 1) - 0.5));
        } catch {
          /* ignore */
        }
      },
      { once: true },
    );
  }
  if (opts.autoplay) void el.play().catch(() => {});
}

export const pauseAudio = () => audio?.pause();
export const seekAudio = (seconds: number) => {
  const el = getAudio();
  if (Number.isFinite(seconds)) el.currentTime = Math.max(0, seconds);
};
