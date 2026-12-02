// OS media integration for the download preview (preview.js): metadata + play/pause/seek
// on the lock screen / desktop widget. No prev/next: the preview has no track list.
import { getMediaOwner, setMediaOwner } from "@/util/mediaOwner";
import { useMeta } from "@/stores/downloadMeta";
import { usePreview } from "@/stores/previewStore";
import type { SegmentPlayer } from "./player";
import { seekTo, togglePreview } from "./controller";

const MAX_DATA_URL = 256 * 1024; // Firefox silently drops very large data: URLs

function artwork(): MediaImage[] {
  const src = useMeta.getState().thumbSrc;
  if (!src || src === window.location.href || src.endsWith("/")) return [];
  if (src.startsWith("data:") && src.length > MAX_DATA_URL) return [];
  const type = src.startsWith("data:") ? src.slice(5).split(/[;,]/)[0] || "image/jpeg" : "image/jpeg";
  return ["96x96", "256x256", "512x512"].map((sizes) => ({ src, sizes, type }));
}

function updateMetadata() {
  const m = useMeta.getState();
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: m.title || "Ametone preview",
      artist: m.artists.join(", "),
      album: m.albums.join(m.delimiter || "|"),
      artwork: artwork(),
    });
  } catch {
    /* Firefox can throw on artwork shapes it dislikes; never break playback */
  }
}

/** Returns `activate`, called when the preview becomes audible. */
export function attachMediaSession(player: SegmentPlayer): () => void {
  if (!("mediaSession" in navigator)) return () => {};
  const ms = navigator.mediaSession;
  const toggle = () => togglePreview();

  const updatePosition = () => {
    const d = usePreview.getState().duration;
    if (!d || !Number.isFinite(d) || !ms.setPositionState) return;
    try {
      ms.setPositionState({ duration: d, position: Math.min(player.currentTime, d), playbackRate: 1 });
    } catch {
      /* ignore */
    }
  };

  const claim = () => {
    const set = (a: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(a, fn); } catch { /* unsupported action */ }
    };
    set("play", () => player.paused && toggle());
    set("pause", () => !player.paused && toggle());
    set("previoustrack", null);
    set("nexttrack", null);
    set("seekto", (d) => d.seekTime != null && seekTo(d.seekTime));
    set("seekbackward", (d) => seekTo(Math.max(0, player.currentTime - (d.seekOffset || 10))));
    set("seekforward", (d) => seekTo(player.currentTime + (d.seekOffset || 10)));
    updateMetadata();
  };

  // The owner guard stops one player's pause from clobbering the other's playbackState.
  usePreview.subscribe((s, prev) => {
    if (s.playing !== prev.playing) {
      if (s.playing) {
        setMediaOwner("preview");
        claim();
        ms.playbackState = "playing";
      } else if (getMediaOwner() === "preview") ms.playbackState = "paused";
    }
    if (s.playing && getMediaOwner() === "preview" && Math.floor(s.currentTime) !== Math.floor(prev.currentTime)) updatePosition();
  });

  return () => {
    if (getMediaOwner() !== "preview") {
      setMediaOwner("preview");
      claim();
    }
    ms.playbackState = "playing";
  };
}
