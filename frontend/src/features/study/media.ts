// The lock screen, the media keys and headsets while a session runs or one of Study's sounds is tried.
import { create } from "zustand";
import { trackCoverUrl, type LibraryItem } from "@/api";
import { APP_BUILD } from "@/app/appBuild";
import { giveBackSession } from "@/features/player/mediaSession";
import { bindNative, nativeUpdate } from "@/features/player/nativePlayback";
import { getMediaOwner, setMediaOwner } from "@/util/mediaOwner";

export interface Entry {
  title: string;
  sub: string;
  track: LibraryItem | null;
  playing: boolean;
  /** The session's: its picture, and how far its round or break is, in seconds. */
  picture?: string;
  part?: { length: number; position: number };
  /** `step` null: there is nothing to skip. */
  on: { play(): void; pause(): void; step: ((d: 1 | -1) => void) | null };
}

const SIDE = 480;
const small = new Map<string, Promise<string>>();
/** The Android service cannot open the page's own addresses, so it gets the picture itself, small. */
function forAndroid(url: string): Promise<string> {
  let p = small.get(url);
  if (!p) {
    p = fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((bmp) => {
      const k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height));
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      return c.toDataURL("image/jpeg", 0.8);
    }).catch(() => "");
    small.set(url, p);
  }
  return p;
}

/** What the entry says now, for the desktop's small player; null while the player has it. */
export const useStudyEntry = create<{ entry: Entry | null }>(() => ({ entry: null }));

export function claimMedia(e: Entry) {
  setMediaOwner("study");
  useStudyEntry.setState({ entry: e });
  const step = e.on.step ?? (() => {});
  const src = new URL(e.picture ?? (e.track ? trackCoverUrl(e.track, 600) : "/icon-512.png"), window.location.href).href;
  bindNative({ play: e.on.play, pause: e.on.pause, stop: e.on.pause, previous: () => step(-1), next: () => step(1), seekto: () => {} });
  const session = !!e.part;
  nativeUpdate({
    title: e.title, artist: e.sub, album: "Study", playing: e.playing, session, skip: !!e.on.step,
    position: e.part?.position ?? 0, duration: e.part?.length ?? 0, ...(e.picture && APP_BUILD ? {} : { artwork: src }),
  });
  if (e.picture && APP_BUILD) void forAndroid(e.picture).then((artwork) => { if (getMediaOwner() === "study") nativeUpdate({ artwork }); });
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
    ms.metadata = new MediaMetadata({ title: e.title, artist: e.sub, album: "Study", artwork: [{ src, sizes: "512x512" }] });
    ms.setPositionState?.(e.part ? { duration: e.part.length, position: Math.min(e.part.position, e.part.length), playbackRate: 1 } : undefined);
  } catch {
    /* ignore */
  }
  ms.playbackState = e.playing ? "playing" : "paused";
  set("play", e.on.play);
  set("pause", e.on.pause);
  set("previoustrack", e.on.step && (() => step(-1)));
  set("nexttrack", e.on.step && (() => step(1)));
  for (const a of ["seekto", "seekbackward", "seekforward"] as const) set(a, null);
}

/** Study is over: the controls are the player's again, its track paused. */
export function releaseMedia() {
  useStudyEntry.setState({ entry: null });
  if (getMediaOwner() === "study") giveBackSession();
}
