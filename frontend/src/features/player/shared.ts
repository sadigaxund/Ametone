import { toastError } from "@/app/toast";
import { useConfig } from "@/app/configStore";
// Shared playback across devices: follow the server's state, show another device's
// playback in this player (no sound here), and stop when another device takes over. Handover and reports: handover.ts.
import { create } from "zustand";
import { getSharedList, isSharedState, listLibrary, postShared, type LibraryItem, type SharedState } from "@/api";
import { queryClient } from "@/app/queryClient";
import { usePlayer, usePlayerTime, type QueueEntry } from "@/stores/playerStore";
import { deviceId } from "./device";
import { getAudio, setBorrowed, borrowed, soundsHere } from "./engine";
import { fadeTo } from "./fade";
import { withoutList } from "./keepList";
import { lapseModes, noteUsed } from "./modes";
import { orderWithout } from "./order";
import { pressedAt } from "./press";
import { controlling, deviceListed } from "./controlState";

interface Shared {
  state: SharedState | null;
  connected: boolean;
  /** "Could not play here" after a failed handover (cleared on the next change). */
  failed: boolean;
}
export const useShared = create<Shared>(() => ({ state: null, connected: false, failed: false }));
export const me = deviceId();

let listVersion = -1;
let sharedList: string[] = [], offset = 0; // server clock minus this clock (s)
let ticker: ReturnType<typeof setInterval> | null = null;
let lastAsk = 0;
const askHandlers: ((s: SharedState) => void)[] = [];

/** Music files changed outside Ametone (LIB-59): the list follows, and those who can help hear of lost files. */
export function onLibrary(d: { lost?: number; away?: boolean }) {
  if (d.away !== undefined) return void useConfig.getState().load();
  // full-refetch: files changed on the server: any number of tracks (the list is asked for as changes).
  void queryClient.invalidateQueries({ queryKey: ["library"], exact: true });
  if (d.lost) toastError(d.lost === 1 ? "1 track lost its file" : `${d.lost} tracks lost their files`);
}

export const onAsk = (fn: (s: SharedState) => void) => askHandlers.push(fn);

/** This device was the one playing, and no other has taken over since. */
let mine = false;
/** A takeover runs here (handover.ts): the other device is still the active one until it succeeds, so its player must
 *  not be put over the track loading here. */
let taking = false;
export const setTaking = (on: boolean) => void (taking = on);
const unownedHandlers: ((s: SharedState) => void)[] = [];
/** This device plays and the server does not know: it restarted, or Play was pressed while the stream was away
 *  (handover.ts claims the player again). */
export const onUnowned = (fn: (s: SharedState) => void) => unownedHandlers.push(fn);

/** The player was closed on some device (playback.ts closes it here too). */
let lastClosed: number | null | undefined;
const closedHandlers: (() => void)[] = [];
export const onClosed = (fn: () => void) => closedHandlers.push(fn);
/** The player was closed here while the server was away: the server hears it at the next connection. */
let closedAway = false;
export const noteClosedAway = () => void (closedAway = true);

/** The next state is the first of a connection: what happened apart is settled with it. */
let first = false;
let joined = false;
let ownOverStale = false;
export function beginStream() {
  first = true;
  listVersion = -1; // a restarted server counts its lists from the start
}
const rejoinHandlers: (() => void)[] = [];
/** Connected again as the active device (handover.ts reports what plays now). */
export const onRejoin = (fn: () => void) => rejoinHandlers.push(fn);

/** Another device makes the sound (this player mirrors it; its controls take over). */
export function remoteActive(): SharedState | null {
  const { state, connected } = useShared.getState();
  return connected && state?.active && state.active !== me ? state : null;
}

/** Controls here need a handover first (another device plays, or nobody does yet). */
export function needsTakeover(): boolean {
  const { state, connected } = useShared.getState();
  return connected && !!state && state.active !== me;
}

export const serverNow = () => Date.now() / 1000 + offset;
/** When Play was last pressed here, on the server's clock; 0 for never. */
export const pressedHere = () => (pressedAt() ? pressedAt() / 1000 + offset : 0);
/** This device, playing since it was apart, goes on: nobody else plays, or Play was pressed here last. An older server
 *  does not say when, so only a track started meanwhile goes on. */
const goesOn = (s: SharedState) => !s.active || (s.pressed === undefined ? !mine : pressedHere() > s.pressed);
/** A device that stopped answering is shown paused where it last was. */
export const sharedPlaying = (s: SharedState) => s.playing && !!s.devices.find((d) => d.id === s.active)?.online;
export const sharedPosition = (s: SharedState) => Math.max(0, s.position + (sharedPlaying(s) ? serverNow() - s.at : 0));
export const sharedListIds = () => sharedList;

/** The server's time of the newest state seen: the stream and the answers to commands come on different connections, so
 *  an older state can arrive after a newer one. */
let newest = 0;
/** Older than one already seen. A whole minute older is the server's clock set back, not a late message. */
const late = (s: SharedState) => s.now < newest && s.now > newest - 60;
/** Keep a command's answer as the newest state without acting on it (a takeover under way shows its own track). */
export function noteState(s: SharedState | null) {
  if (!s || late(s)) return;
  newest = s.now;
  offset = s.now - Date.now() / 1000;
  useShared.setState({ state: s });
}

export async function onState(s: SharedState) {
  if (!isSharedState(s)) return; // never let a stray body replace the state (it blanked the app)
  if (late(s)) return;
  // Opened while another device's player has stood still for an hour: this one keeps its own track until something plays.
  if (s.stale && s.active !== me && ((first && !joined) || ownOverStale)) {
    ownOverStale = true;
    s = { ...s, active: null, track_id: null };
  } else ownOverStale = false;
  newest = s.now;
  offset = s.now - Date.now() / 1000;
  useShared.setState({ state: s, failed: false });
  deviceListed(s.apart ?? []);
  if (controlling()) { // the player shows the controlled device; what happens here counts again afterwards
    first = false;
    joined = true;
    return;
  }
  if (s.list_version !== listVersion) {
    try {
      const l = await getSharedList();
      sharedList = l.list;
      listVersion = l.list_version;
    } catch {
      /* next state retries */
    }
    if (late(s)) return; // a newer state came while the list loaded
  }
  const sounding = !taking && !leaving && soundsHere();
  const was = mine;
  const opening = first;
  const rejoined = first && joined;
  first = false;
  joined = true;
  if (s.active === me) {
    mine = true;
    if (withoutList() && s.track_id && sharedList.includes(s.track_id) && s.track_id === keyOf(usePlayer.getState().track)) {
      const l = listOf(s);
      if (l.list.length) usePlayer.getState().patch(l);
    }
    if (closedAway && rejoined && !sounding) void postShared("close", { device: me });
    else if (rejoined) rejoinHandlers.forEach((fn) => fn());
  } else if (sounding && (!was || opening) && goesOn(s)) {
    closedAway = false;
    unownedHandlers.forEach((fn) => fn(s));
    return;
  } else if (s.active && !taking) {
    if (was || sounding) lostActive();
    mine = false;
  } else if (mine) unownedHandlers.forEach((fn) => fn(s)); // a server that restarted: the music plays on
  closedAway = false;
  // Closed on a device: closed here too, unless Play was pressed here after it.
  const newer = opening && sounding && pressedHere() > (s.closed ?? 0);
  if (s.closed && s.closed !== lastClosed && usePlayer.getState().track && !newer && !taking) closedHandlers.forEach((fn) => fn());
  lastClosed = s.closed;
  if (s.ask?.device === me && s.ask.since !== lastAsk) {
    lastAsk = s.ask.since;
    askHandlers.forEach((fn) => fn(s));
  }
  if (taking) return;
  if (s.active && s.active !== me) mirror(s);
  else freeze();
}

/** Another device's player stands still on screen: paused, at the position it shows. */
export function freeze() {
  stopTicker();
  if (borrowed()) usePlayer.getState().patch({ playing: false, loading: false });
}

/** Another device took over: fade out and stop (the track stays loaded for a quick take back). */
const lostActive = () => void stopHere();

/** The fade out runs: this sound is ending, not one started here. */
let leaving = false;
/** Before another device is controlled: this one's sound ends, and the others hear that it is paused here. */
export async function settleHere() {
  await stopHere();
  if (useShared.getState().state?.active === me) await postShared("report", { device: me, playing: false, position: getAudio().currentTime || 0 });
}
export async function stopHere() {
  const el = getAudio();
  if (el.paused) return;
  leaving = true;
  try {
    await fadeTo(el, 0, 150);
  } finally {
    leaving = false;
    el.pause();
    el.volume = 1;
  }
}

export function libraryItems(): LibraryItem[] {
  return queryClient.getQueryData<{ items: LibraryItem[] }>(["library"])?.items ?? [];
}

export const keyOf = (t: LibraryItem | null) => t && (t.track_id || t.youtube_id);

/** Tracks by id; the library is asked again when `wanted` is one this page has not seen yet. */
export async function findTracks(ids: string[], wanted?: string): Promise<LibraryItem[]> {
  if (wanted && !libraryItems().some((t) => keyOf(t) === wanted)) {
    await queryClient.fetchQuery({ queryKey: ["library"], queryFn: () => listLibrary(queryClient.getQueryData(["library"])), staleTime: 0 }).catch(() => {});
  }
  const byKey = new Map(libraryItems().map((t) => [keyOf(t), t]));
  return ids.flatMap((k) => byKey.get(k) ?? []);
}
export const findTrack = async (id: string) => (await findTracks([id], id))[0];

let qid = 1e6;
/** A list of ids (the server's own unless given) in this player's form: order, queue and modes with it. */
export function listOf(s: Pick<SharedState, "track_id" | "queue" | "order" | "pos" | "shuffle" | "repeat" | "label">, ids = sharedList) {
  const byKey = new Map(libraryItems().map((it) => [it.track_id || it.youtube_id, it]));
  const list = ids.flatMap((k) => byKey.get(k) ?? []);
  const queue: QueueEntry[] = s.queue.flatMap((k) => { const t = byKey.get(k); return t ? [{ qid: ++qid, track: t }] : []; });
  return {
    list, queue, historyPos: [], shuffle: s.shuffle, repeat: s.repeat, contextLabel: s.label,
    ...orderWithout(s.order, s.pos, ids.map((k) => byKey.has(k))), // tracks this device lacks are left out
  };
}

/** Show the active device's playback in this player: track, list, order, queue, modes, and a moving position. */
function mirror(s: SharedState) {
  usePlayer.getState().patch({
    ...listOf(s), track: libraryItems().find((t) => keyOf(t) === s.track_id) ?? null, playing: sharedPlaying(s), loading: false,
  });
  setBorrowed(!!usePlayer.getState().track);
  if (s.played_at) noteUsed((s.played_at - offset) * 1000);
  lapseModes();
  const tick = () => usePlayerTime.setState({ currentTime: Math.min(sharedPosition(s), s.duration || Infinity), duration: s.duration });
  tick();
  stopTicker();
  if (sharedPlaying(s)) ticker = setInterval(tick, 500);
}

function stopTicker() {
  if (ticker) clearInterval(ticker);
  ticker = null;
}

// Starts timers and listeners once per page: a hot update would add a second set, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
