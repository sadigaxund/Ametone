import { isPhoneLibrary, serverFetch, serverLink } from "@/api/server";
import { who, whoNow } from "@/api/away/who";
import { SERVER_BACK_EVENT, SERVER_FRESH_EVENT } from "@/api/away";
import { GUEST, guestPath } from "@/app/guest";
import { guestFetch, shareOf, type GuestLink } from "@/features/guest/link";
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
  /** Someone else's link: the listen counts there, as this device's guest. */
  link?: GuestLink;
}

let cur: Listen | null = null;

/** A track was loaded. Sends the previous listen first. */
export function beginListen(track: LibraryItem, compact: boolean, autoplay = true) {
  endListen();
  if (track.file) return; // an opened file is in no stats
  const stored = useOffline.getState().byTrack[track.id]?.state === "stored";
  cur = {
    trackId: track.track_id || track.youtube_id, seconds: 0, played: false, finished: false,
    source: stored ? "device" : compact ? "compact" : "server",
    started: autoplay ? performance.now() : null, ttfs: null, last: null, duration: 0, position: 0,
    link: track.share ? shareOf(track.share) : undefined,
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

/** A listen that waits, and whose it is: the server and account it was made with (api/away/who.ts), or the phone's own
 *  library. It goes to no other one. "" (a page on its own server, or kept by an older version): whoever is there. */
type Waiting = { to: string; body: string };
const here = () => (isPhoneLibrary() ? "phone" : whoNow());

function readQueue(): Waiting[] {
  try {
    const q: unknown = JSON.parse(localStorage.getItem(QUEUE) ?? "[]");
    return (Array.isArray(q) ? q : []).flatMap((x: unknown) =>
      typeof x === "string" ? [{ to: "", body: x }] : x && typeof (x as Waiting).body === "string" ? [x as Waiting] : []);
  } catch {
    return [];
  }
}
const writeQueue = (q: Waiting[]) => localStorage.setItem(QUEUE, JSON.stringify(q.slice(-QUEUE_MAX)));
const mine = (x: Waiting) => !x.to || x.to === here();

/** Send queued listens in order; stops at the first failure (offline, server down) and keeps the rest for later. */
export async function flushListens(beacon = false) {
  if (flushing) return;
  flushing = true;
  try {
    if (!GUEST && !beacon) await who();
    for (let next = readQueue().find(mine); next; next = readQueue().find(mine)) {
      const { body } = next;
      const sent = beacon && !serverLink().base && !serverLink().token
        ? navigator.sendBeacon?.(LISTEN_PATH, new Blob([body], { type: "application/json" })) ?? false
        : await serverFetch(LISTEN_PATH, { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true })
            .then((r) => r.ok)
            .catch(() => false);
      if (!sent) break;
      writeQueue(readQueue().filter((x) => x.body !== body)); // each has an id of its own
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
  if (l.link) {
    writeLinkQueue([...readLinkQueue(), { link: l.link, body }]);
    void flushLinkListens();
    return;
  }
  writeQueue([...readQueue(), { to: GUEST ? "" : here(), body }]);
  void flushListens(beacon);
}

// Listens to other people's links wait in their own queue, each with its link, and go straight to that server.
const LINK_QUEUE = "ametone.link-listens";
type LinkListen = { link: GuestLink; body: string };
function readLinkQueue(): LinkListen[] {
  try {
    const q: unknown = JSON.parse(localStorage.getItem(LINK_QUEUE) ?? "[]");
    return Array.isArray(q) ? q.filter((x): x is LinkListen => !!x && typeof x.body === "string" && typeof x.link?.base === "string") : [];
  } catch {
    return [];
  }
}
const writeLinkQueue = (q: LinkListen[]) => localStorage.setItem(LINK_QUEUE, JSON.stringify(q.slice(-200)));
let linkFlushing = false;

async function flushLinkListens() {
  if (linkFlushing) return;
  linkFlushing = true;
  try {
    for (let q = readLinkQueue(); q.length; q = readLinkQueue()) {
      const { link, body } = q[0]!;
      const r = await guestFetch(link, "/api/listen", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => null);
      if (!r) break; // offline: try again later
      writeLinkQueue(readLinkQueue().slice(1)); // sent, or refused for good (an ended link)
    }
  } finally {
    linkFlushing = false;
  }
}

// Listens made while the server was away go as soon as it answers again.
if (typeof window !== "undefined") {
  window.addEventListener(SERVER_BACK_EVENT, () => void flushListens());
  window.addEventListener(SERVER_FRESH_EVENT, () => void flushListens()); // kept from before the app was closed
  window.addEventListener("online", () => void flushLinkListens());
}
