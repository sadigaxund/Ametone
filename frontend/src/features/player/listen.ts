// Listening stats (Stats tab): one report per listen with the seconds actually heard, whether it counted as a play,
// finished or was skipped, where it played from and the time to first sound. The server keeps only running totals.
import type { LibraryItem } from "@/api";
import { useOffline } from "@/features/offline/store";

interface Listen {
  trackId: string;
  seconds: number;
  played: boolean;
  finished: boolean;
  source: "device" | "compact" | "server";
  started: number;
  ttfs: number | null;
  last: number | null;
  duration: number;
  position: number;
}

let cur: Listen | null = null;

/** A track was loaded. Sends the previous listen first. */
export function beginListen(track: LibraryItem, compact: boolean) {
  endListen();
  const stored = useOffline.getState().byTrack[track.id]?.state === "stored";
  cur = {
    trackId: track.track_id || track.youtube_id, seconds: 0, played: false, finished: false,
    source: stored ? "device" : compact ? "compact" : "server",
    started: performance.now(), ttfs: null, last: null, duration: 0, position: 0,
  };
}

/** First sound of this listen (the `playing` event). */
export function listenPlaying() {
  if (cur && cur.ttfs === null) cur.ttfs = Math.round(performance.now() - cur.started);
}

/** Playback moved on: count the time heard (seeks and pauses are not counted). */
export function listenTime(t: number, duration: number, playing: boolean) {
  if (!cur) return;
  const d = cur.last === null ? 0 : t - cur.last;
  if (playing && d > 0 && d < 2) cur.seconds += d;
  cur.last = t;
  cur.position = t;
  cur.duration = duration;
}

export const listenCounted = () => cur && (cur.played = true);

export function listenFinished() {
  if (!cur) return;
  cur.finished = true;
  endListen();
}

/** Send the open listen (track change, stop, page closed). Left before half way counts as a skip. */
export function endListen() {
  const l = cur;
  cur = null;
  if (!l || l.seconds < 1) return;
  const skipped = !l.finished && l.duration > 0 && l.position < l.duration * 0.5;
  const body = JSON.stringify({
    track_id: l.trackId, seconds: Math.round(l.seconds), played: l.played, finished: l.finished, skipped,
    source: l.source, ttfs_ms: l.ttfs,
  });
  const blob = new Blob([body], { type: "application/json" });
  if (!navigator.sendBeacon?.("/stats/listen", blob)) {
    void fetch("/stats/listen", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  }
}
