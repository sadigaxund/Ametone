// OS media integration for library playback (updateMediaSession / bindMediaHandlers in library.js).
// Coordinated with the download preview through `mediaOwner`: whoever plays last re-applies its
// own metadata + handlers, and only the owner may change `playbackState`.
import { coverUrl, trackTitle, type LibraryItem } from "@/api";
import { getMediaOwner, setMediaOwner } from "@/util/mediaOwner";
import { usePlayer } from "@/stores/playerStore";
import { getAudio, seekAudio } from "./engine";
import { previousOrRestart, step } from "./playback";
import { softPause, softPlay } from "./fade";

const SEEK_DEFAULT = 10;
const supported = () => "mediaSession" in navigator;

export function updateMetadata(track: LibraryItem | null = usePlayer.getState().track) {
  if (!supported() || !track) return;
  const src = `${window.location.origin}${coverUrl(track.id, track.updated_at)}`;
  // Firefox can throw on artwork shapes it dislikes; never let that break playback.
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: trackTitle(track),
      artist: track.artists.join(", "),
      album: track.album || "",
      artwork: ["96x96", "256x256", "512x512"].map((sizes) => ({ src, sizes, type: "image/jpeg" })),
    });
  } catch {
    /* ignore */
  }
}

export function updatePosition() {
  if (!supported() || !navigator.mediaSession.setPositionState) return;
  const el = getAudio();
  if (!el.duration || !Number.isFinite(el.duration)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: el.duration,
      position: Math.min(el.currentTime, el.duration),
      playbackRate: el.playbackRate || 1,
    });
  } catch {
    /* ignore */
  }
}

export function bindHandlers() {
  if (!supported()) return;
  const ms = navigator.mediaSession;
  const el = getAudio();
  const set = (a: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(a, fn);
    } catch {
      /* unsupported action */
    }
  };
  set("play", () => softPlay(el));
  set("pause", () => softPause(el));
  set("previoustrack", previousOrRestart);
  set("nexttrack", () => step(1));
  set("seekto", (d) => {
    if (d.seekTime != null) {
      seekAudio(d.seekTime);
      updatePosition();
    }
  });
  set("seekbackward", (d) => seekAudio(el.currentTime - (d.seekOffset || SEEK_DEFAULT)));
  set("seekforward", (d) => seekAudio(Math.min(el.duration || 1e9, el.currentTime + (d.seekOffset || SEEK_DEFAULT))));
}

/** Library `play`: take the session (Firefox/Zen only pick metadata + handlers up after a play). */
export function claimSession() {
  if (!supported()) return;
  setMediaOwner("library");
  navigator.mediaSession.playbackState = "playing";
  updateMetadata();
  bindHandlers();
}

export function markPaused() {
  if (supported() && getMediaOwner() === "library") navigator.mediaSession.playbackState = "paused";
}
