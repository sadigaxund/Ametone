// The single global library <audio> element. Plain TS, no React:
// it keeps playing across view switches because nothing here is tied to a component.
import { audioUrl, type LibraryItem } from "@/api";
import { streamCompact } from "@/features/offline/streaming";
import { storedCopy } from "@/features/offline/appCopy";
import { APP_BUILD } from "@/app/appBuild";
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
  beginListen(track, compact, opts.autoplay);
  const url = audioUrl(track);
  // A file on this phone (docs/plan.md 9c) has no server query to add the Compact choice to.
  const net = compact && url.includes("?") ? `${url}&q=compact` : url;
  el.dataset.server = net; // the player's one retry goes here (recover.ts), also when a stored copy was playing
  const token = ++loads;
  if (APP_BUILD && url.includes("?")) {
    // The app has no service worker: a copy stored on this device plays from there (features/offline/appCopy.ts).
    void storedCopy(track, compact).then((blob) => token === loads && start(el, blob ?? net, opts));
  } else start(el, net, opts);
}

let loads = 0;

function start(el: HTMLAudioElement, src: string, opts: { autoplay: boolean; startAt?: number }) {
  el.src = src;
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
