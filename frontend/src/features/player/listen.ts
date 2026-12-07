import { serverFetch, serverLink } from "@/api/server";
import { SERVER_BACK_EVENT } from "@/api/away";
import { GUEST, guestPath } from "@/app/guest";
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
  /** When Play was asked for: at load for a track that starts playing, else at the first play (a track restored
   *  paused waits for the user; that wait is not time to first sound). */
  started: number | null;
  ttfs: number | null;
  last: number | null;
  duration: number;
  position: number;
}

let cur: Listen | null = null;

/** A track was loaded. Sends the previous listen first. */
export function beginListen(track: LibraryItem, compact: boolean, autoplay = true) {
  endListen();
  const stored = useOffline.getState().byTrack[track.id]?.state === "stored";
  cur = {
    trackId: track.track_id || track.youtube_id, seconds: 0, played: false, finished: false,
    source: stored ? "device" : compact ? "compact" : "server",
    started: autoplay ? performance.now() : null, ttfs: null, last: null, duration: 0, position: 0,
  };
}

/** Play was asked for (the `play` event): a paused track's clock starts here. */
export function listenPlayAsked() {
  if (cur && cur.started === null) cur.started = performance.now();
}

/** First sound of this listen (the `playing` event). */
export function listenPlaying() {
  if (cur && cur.ttfs === null && cur.started !== null) cur.ttfs = Math.round(performance.now() - cur.started);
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

// A guest's listens go to the share (they count on the link), in their own queue.
const QUEUE = GUEST ? `ametone.guest-listens.${GUEST}` : "ametone.listens.v1";
const LISTEN_PATH = GUEST ? guestPath("/api/listen") : "/stats/listen";
const QUEUE_MAX = 1000;
let flushing = false;

function readQueue(): string[] {
  try {
    const q: unknown = JSON.parse(localStorage.getItem(QUEUE) ?? "[]");
    return Array.isArray(q) ? q.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
const writeQueue = (q: string[]) => localStorage.setItem(QUEUE, JSON.stringify(q.slice(-QUEUE_MAX)));

/** Send queued listens in order; stops at the first failure (offline, server down) and keeps the rest for later. */
export async function flushListens(beacon = false) {
  if (flushing) return;
  flushing = true;
  try {
    for (let q = readQueue(); q.length; q = readQueue()) {
      const body = q[0]!;
      const sent = beacon && !serverLink().base && !serverLink().token
        ? navigator.sendBeacon?.(LISTEN_PATH, new Blob([body], { type: "application/json" })) ?? false
        : await serverFetch(LISTEN_PATH, { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true })
            .then((r) => r.ok)
            .catch(() => false);
      if (!sent) break;
      writeQueue(readQueue().slice(1));
    }
  } finally {
    flushing = false;
  }
}

/** Send the open listen (track change, stop, page closed). Left before half way counts as a skip. Listens made
 *  offline wait on this device; each carries an id (the server counts it once) and the time it happened. */
export function endListen(beacon = false) {
  const l = cur;
  cur = null;
  if (!l || l.seconds < 1) return;
  const skipped = !l.finished && l.duration > 0 && l.position < l.duration * 0.5;
  const body = JSON.stringify({
    id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, at: new Date().toISOString(),
    track_id: l.trackId, seconds: Math.round(l.seconds), played: l.played, finished: l.finished, skipped,
    source: l.source, ttfs_ms: l.ttfs,
  });
  writeQueue([...readQueue(), body]);
  void flushListens(beacon);
}

// Listens made while the server was away go as soon as it answers again.
if (typeof window !== "undefined") window.addEventListener(SERVER_BACK_EVENT, () => void flushListens());
