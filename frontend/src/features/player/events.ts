import { isLinkId } from "@/features/guest/link";
// Wires the audio element to the store, media session, resume state and play stats. Run once.
import { markPlayed } from "@/api";
import { toastError } from "@/app/toast";
import { stopPlayback as stopPreview } from "@/features/download/preview/controller";
import { usePlayer, usePlayerTime } from "@/stores/playerStore";
import { usePreview } from "@/stores/previewStore";
import { pauseLive } from "@/features/backdrop/live";
import { getMediaOwner } from "@/util/mediaOwner";
import { allAudio, disarmStat, getArmedStatId, getAudio, onAudio } from "./engine";
import { fadeWindow, prepareCrossfade, requestFade, takeFadeRequest } from "./crossfade";
import { claimSession, markPaused, updateMetadata, updatePosition } from "./mediaSession";
import { hasNextAuto, setSleep, step, updateEverywhere } from "./playback";
import { endListen, flushListens, listenCounted, listenFinished, listenPlayAsked, listenPlaying, listenTime } from "./listen";
import { clearResume, saveResume } from "./resume";
import { restOutput, routeOutput, wakeOutput, setSource } from "./output";
import { recover, watchStalls } from "./recover";
import { retryWhilePlaying } from "@/app/retry";
import { setFileHold } from "@/api/local/fileHold";
import { audibleIntent } from "./fade";
import { cutTail } from "./crossfade";
import { trackKey } from "@/util/trackKey";

const RESUME_SAVE_MS = 3000;
const STAT_MAX_SECONDS = 30;

let started = false;
let lastResumeSave = 0;

function countPlay(id: number) {
  disarmStat();
  listenCounted();
  if (isLinkId(id)) return; // someone else's link (the play counts there, through the listen report) or an opened file
  markPlayed(id)
    .then((stats) => {
      // The server's count, in the player and the library list (VIS-25: no whole-list download per play).
      updateEverywhere(id, (t) => ({ ...t, play_count: stats.play_count, last_played: stats.last_played, recent_plays: (t.recent_plays ?? 0) + 1 }));
    })
    .catch(() => {});
}

let failHandler: (() => boolean) | null = null;
/** Take over a track that cannot play (true: handled, no error shown). One at a time; null gives it back. */
export function setFailHandler(fn: (() => boolean) | null) {
  failHandler = fn;
}

export function initPlayer() {
  if (started) return;
  started = true;
  const patch = usePlayer.getState().patch;
  // The shared output (output.ts) opens on the first click or key anywhere, so its one-time cost never lands on Play.
  // With Crossfade on, both elements are routed then too (the fade needs them on the audio clock).
  const route = () => {
    routeOutput(allAudio());
    prepareCrossfade();
    window.removeEventListener("pointerdown", route, true);
    window.removeEventListener("keydown", route, true);
  };
  window.addEventListener("pointerdown", route, true);
  window.addEventListener("keydown", route, true);

  onAudio("play", () => {
    listenPlayAsked();
    wakeOutput();
    patch({ playing: true });
    pauseLive(); // one player audible at a time: the phone editor's, and Import's preview
    stopPreview();
    claimSession();
  });
  onAudio("pause", () => {
    cutTail(); // a pause during a crossfade ends it
    restOutput();
    patch({ playing: false });
    markPaused();
  });
  onAudio("waiting", () => patch({ loading: true }));
  onAudio("playing", () => {
    patch({ loading: false });
    listenPlaying();
  });
  onAudio("canplay", () => patch({ loading: false }));
  onAudio("loadedmetadata", (el) => {
    if (el.paused) patch({ loading: false }); // a restored, paused track: Firefox fires no canplay until it plays
    usePlayerTime.setState({ duration: el.duration });
    updatePosition();
  });
  const failed = () => {
    if (failHandler?.()) return; // e.g. an ended Shared list skips what it can no longer load
    patch({ playing: false, loading: false });
    toastError("Could not play this track");
  };
  onAudio("error", (el) => {
    if (!el.getAttribute("src")) return;
    recover("error", failed);
  });
  watchStalls(failed);
  retryWhilePlaying(() => !getAudio().paused);
  // A phone file being rewritten (new tags or cover): let go of it, then load it again at the same place.
  setFileHold((id) => {
    if (usePlayer.getState().track?.id !== id) return () => {};
    const el = getAudio();
    const src = el.getAttribute("src");
    if (!src) return () => {};
    const at = el.currentTime, play = !el.paused;
    el.pause();
    el.removeAttribute("src");
    el.load();
    return () => {
      if (usePlayer.getState().track?.id !== id || el.getAttribute("src")) return; // moved on meanwhile
      el.addEventListener("loadedmetadata", () => { try { el.currentTime = at; } catch { /* ignore */ } }, { once: true });
      setSource(el, src);
      if (play) void el.play().catch(() => {});
    };
  });
  onAudio("ended", () => {
    listenFinished();
    clearResume(); // finished tracks should not resurrect on reload
    patch({ playing: false });
    // Sleep at end of track: stop here (the queue is kept).
    if (usePlayer.getState().sleep === "eot") setSleep("off");
    else step(1, true);
  });
  onAudio("timeupdate", (el) => {
    // Safety net: the shown play state follows the sound. Once the phone showed Paused while the track
    // played on (cause still being looked for); a pause still fading out counts as paused, so it is never undone.
    const audible = audibleIntent(el);
    if (audible !== usePlayer.getState().playing && usePlayer.getState().track) patch({ playing: audible });
    if (!el.duration) return;
    usePlayerTime.setState({ currentTime: el.currentTime, duration: el.duration });
    updatePosition();
    listenTime(el.currentTime, el.duration, !el.paused);
    // Crossfade: the last seconds start the next track over this one's end (crossfade.ts); else "ended" cuts.
    if (fadeWindow(el) && hasNextAuto() && usePlayer.getState().sleep !== "eot") {
      listenFinished();
      clearResume();
      requestFade();
      step(1, true);
      takeFadeRequest(); // unused when the step loaded nothing
      return;
    }
    const cur = usePlayer.getState().track;
    const id = cur?.id;
    if (id == null || !cur || cur.file) return;
    if (Date.now() - lastResumeSave > RESUME_SAVE_MS) {
      lastResumeSave = Date.now();
      saveResume(id, trackKey(cur), el.currentTime);
    }
    // Count a play past 30 s (or half of a short track), not on the first instant.
    if (getArmedStatId() === id && el.currentTime > Math.min(STAT_MAX_SECONDS, el.duration * 0.5)) countPlay(id);
  });

  // The OS metadata follows the track (title/artist/cover version) while the library owns the session.
  usePlayer.subscribe((s, prev) => {
    const a = s.track;
    const b = prev.track;
    if (a && (a.id !== b?.id || a.updated_at !== b.updated_at) && getMediaOwner() === "library") updateMetadata(a);
  });
  // A closed page still reports the listen it was in.
  window.addEventListener("pagehide", () => endListen(true));
  window.addEventListener("online", () => void flushListens());
  void flushListens(); // listens made while offline
  // The download preview starting pauses the library.
  usePreview.subscribe((s, prev) => {
    if (s.playing && !prev.playing) getAudio().pause();
  });
}
