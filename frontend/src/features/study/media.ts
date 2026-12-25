// The lock screen, the media keys and headsets while Study's sound is the one that plays.
import { trackCoverUrl, type LibraryItem } from "@/api";
import { giveBackSession } from "@/features/player/mediaSession";
import { bindNative, nativeUpdate } from "@/features/player/nativePlayback";
import { getMediaOwner, setMediaOwner } from "@/util/mediaOwner";

interface Controls { play(): void; pause(): void; step(d: 1 | -1): void }

export function claimMedia(title: string, sub: string, track: LibraryItem | null, playing: boolean, on: Controls) {
  setMediaOwner("study");
  const src = new URL(track ? trackCoverUrl(track, 600) : "/icon-512.png", window.location.href).href;
  bindNative({ play: on.play, pause: on.pause, stop: on.pause, previous: () => on.step(-1), next: () => on.step(1), seekto: () => {} });
  nativeUpdate({ title, artist: sub, album: "Study", artwork: src, playing, position: 0, duration: 0 });
  if (!("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  const set = (a: MediaSessionAction, fn: (() => void) | null) => {
    try {
      ms.setActionHandler(a, fn);
    } catch {
      /* unsupported action */
    }
  };
  try {
    ms.metadata = new MediaMetadata({ title, artist: sub, album: "Study", artwork: [{ src, sizes: "512x512" }] });
    ms.setPositionState?.();
  } catch {
    /* ignore */
  }
  ms.playbackState = playing ? "playing" : "paused";
  set("play", on.play);
  set("pause", on.pause);
  set("previoustrack", () => on.step(-1));
  set("nexttrack", () => on.step(1));
  for (const a of ["seekto", "seekbackward", "seekforward"] as const) set(a, null);
}

/** Study's sound is over: the controls are the player's again, its track paused. */
export function releaseMedia() {
  if (getMediaOwner() === "study") giveBackSession();
}
