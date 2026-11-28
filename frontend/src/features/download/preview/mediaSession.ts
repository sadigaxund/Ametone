// OS media integration for the download preview (preview.js): metadata + play/pause/seek
// on the lock screen / desktop widget. No prev/next: the preview has no track list.
import { getMediaOwner, setMediaOwner } from "@/util/mediaOwner";
import { useMeta } from "@/stores/downloadMeta";
import { usePreview } from "@/stores/previewStore";
import type { PreviewEngine } from "./engine";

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
      title: m.title || "Youtify preview",
      artist: m.artists.join(", "),
      album: m.albums.join(m.delimiter || "|"),
      artwork: artwork(),
    });
  } catch {
    /* Firefox can throw on artwork shapes it dislikes; never break playback */
  }
}

/** Returns `activate`, called when the preview becomes audible (see deviations in the port notes). */
export function attachMediaSession(engine: PreviewEngine): () => void {
  if (!("mediaSession" in navigator)) return () => {};
  const ms = navigator.mediaSession;
  const el = () => engine.active;

  const updatePosition = () => {
    // On a tail the element is only the rest of the track: report source time against the whole source.
    const d = engine.origin > 0 ? usePreview.getState().duration : el().duration;
    if (!d || !Number.isFinite(d) || !ms.setPositionState) return;
    try {
      ms.setPositionState({ duration: d, position: Math.min(engine.currentTime, d), playbackRate: 1 });
    } catch {
      /* ignore */
    }
  };

  const claim = () => {
    const set = (a: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(a, fn); } catch { /* unsupported action */ }
    };
    set("play", () => void el().play());
    set("pause", () => el().pause());
    set("previoustrack", null);
    set("nexttrack", null);
    set("seekto", (d) => {
      if (d.seekTime != null) {
        if (engine.origin > 0) engine.seek(d.seekTime);
        else el().currentTime = d.seekTime;
        updatePosition();
      }
    });
    set("seekbackward", (d) => {
      if (engine.origin > 0) engine.seek(Math.max(0, engine.currentTime - (d.seekOffset || 10)));
      else el().currentTime = Math.max(0, el().currentTime - (d.seekOffset || 10));
    });
    set("seekforward", (d) => {
      if (engine.origin > 0) engine.seek(engine.currentTime + (d.seekOffset || 10));
      else el().currentTime = Math.min(el().duration || 1e9, el().currentTime + (d.seekOffset || 10));
    });
    updateMetadata();
  };

  // The owner guard stops one player's pause from clobbering the other's playbackState.
  engine.elements.forEach((e) => {
    e.addEventListener("play", () => {
      if (e !== engine.active) return;
      setMediaOwner("preview");
      claim();
      ms.playbackState = "playing";
    });
    e.addEventListener("pause", () => {
      if (e !== engine.active || getMediaOwner() !== "preview") return;
      ms.playbackState = "paused";
    });
    e.addEventListener("loadedmetadata", () => {
      if (e === engine.active && getMediaOwner() === "preview") updatePosition();
    });
    e.addEventListener("timeupdate", () => {
      if (e === engine.active && getMediaOwner() === "preview") updatePosition();
    });
  });

  return () => {
    if (getMediaOwner() !== "preview") {
      setMediaOwner("preview");
      claim();
    }
    ms.playbackState = "playing";
  };
}
