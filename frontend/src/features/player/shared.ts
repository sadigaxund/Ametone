import { toastError } from "@/app/toast";
import { useConfig } from "@/app/configStore";
import { isPhoneLibrary } from "@/api/server";
import { mediaUrl } from "@/api/server";
// Shared playback across devices (docs/shared-playback-design.md): follow the server's state, show another device's
// playback in this player (no sound here), and stop when another device takes over. Handover and reports: handover.ts.
import { create } from "zustand";
import { getSharedList, isSharedState, type LibraryItem, type SharedState } from "@/api";
import { queryClient } from "@/app/queryClient";
import { usePlayer, usePlayerTime, type QueueEntry } from "@/stores/playerStore";
import { deviceId, deviceKind, deviceName } from "./device";
import { getAudio, soundsHere } from "./engine";
import { fadeTo } from "./fade";

interface Shared {
  state: SharedState | null;
  connected: boolean;
  /** "Could not play here" after a failed handover (cleared on the next change). */
  failed: boolean;
}
export const useShared = create<Shared>(() => ({ state: null, connected: false, failed: false }));
export const me = deviceId();

let es: EventSource | null = null;
let listVersion = -1;
let sharedList: string[] = [];
let offset = 0; // server clock minus this clock (s)
let ticker: ReturnType<typeof setInterval> | null = null;
let lastAsk = 0;
const askHandlers: ((s: SharedState) => void)[] = [];

/** Connect (library mode only). EventSource reconnects by itself after a network gap. */
export function startShared() {
  if (es || typeof EventSource === "undefined" || sharingOff()) return;
  const q = new URLSearchParams({ device: me, name: deviceName(), kind: deviceKind() });
  es = new EventSource(mediaUrl(`/playback/events?${q}`));
  es.addEventListener("state", (e) => void onState(JSON.parse((e as MessageEvent<string>).data) as SharedState));
  es.addEventListener("library", (e) => onLibrary(JSON.parse((e as MessageEvent<string>).data) as { lost?: number; away?: boolean }));
  es.onopen = () => useShared.setState({ connected: true });
  es.onerror = () => useShared.setState({ connected: false });
}

/** Music files changed outside Ametone (LIB-59): the list follows, and those who can help hear of lost files. */
function onLibrary(d: { lost?: number; away?: boolean }) {
  if (d.away !== undefined) return void useConfig.getState().load();
  // full-refetch: files changed on the server: any number of tracks (the list is asked for as changes).
  void queryClient.invalidateQueries({ queryKey: ["library"], exact: true });
  if (d.lost) toastError(d.lost === 1 ? "1 track lost its file" : `${d.lost} tracks lost their files`);
}

/** After a rename: reconnect so every device sees the new name. */
export function reconnectShared() {
  es?.close();
  es = null;
  startShared();
}

/** `localStorage["ametone.shared"]="off"`: this device plays on its own (tests of the solo player use it). */
function sharingOff(): boolean {
  try {
    return isPhoneLibrary() || localStorage.getItem("ametone.shared") === "off"; // the phone library plays here only
  } catch {
    return false;
  }
}

export const onAsk = (fn: (s: SharedState) => void) => askHandlers.push(fn);

/** This device was the one playing, and no other has taken over since. */
let mine = false;
/** A takeover runs here (handover.ts): the other device is still the active one until it succeeds, so its player must
 *  not be put over the track loading here (2026-12-12: sound without a player on the phone). */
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
/** Playing as far as this device can tell: a device that stopped answering is shown paused where it last was. */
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
  if (!isSharedState(s)) return; // never let a stray body replace the state (it blanked the app: 2026-12-02)
  if (late(s)) return;
  newest = s.now;
  offset = s.now - Date.now() / 1000;
  useShared.setState({ state: s, failed: false });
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
  // Started here while the server did not know (the stream was away): this press is the newest, so nothing the server
  // remembers from before closes it or takes its place.
  const started = !mine && !taking && !leaving && soundsHere();
  // Only another device taking over stops this one. Nobody at all is a server that restarted (its rooms live in
  // memory): the music went silent there until 2026-12-12.
  if (s.active === me) mine = true;
  else if (started) {
    unownedHandlers.forEach((fn) => fn(s));
    return;
  } else if (s.active && !taking) {
    if (mine) lostActive();
    mine = false;
  } else if (mine) unownedHandlers.forEach((fn) => fn(s));
  // Closed on a device (owner, 2026-12-08: swiping the island away on the phone came back on its next start): closed
  // here too, including a track this device brought back from its own last session before the room said so.
  if (s.closed && s.closed !== lastClosed && usePlayer.getState().track && !started && !taking) closedHandlers.forEach((fn) => fn());
  lastClosed = s.closed;
  if (s.ask?.device === me && s.ask.since !== lastAsk) {
    lastAsk = s.ask.since;
    askHandlers.forEach((fn) => fn(s));
  }
  if (taking) return;
  if (s.active && s.active !== me) mirror(s);
  else stopTicker();
}

/** Another device took over: fade out and stop (the track stays loaded for a quick take back). */
const lostActive = () => void stopHere();

/** The fade out runs: this sound is ending, not one started here. */
let leaving = false;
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

function libraryItems(): LibraryItem[] {
  return queryClient.getQueryData<{ items: LibraryItem[] }>(["library"])?.items ?? [];
}

let qid = 1e6;
/** Show the active device's playback in this player: track, list, order, queue, modes, and a moving position. */
function mirror(s: SharedState) {
  const byKey = new Map(libraryItems().map((it) => [it.track_id || it.youtube_id, it]));
  const list = sharedList.flatMap((k) => byKey.get(k) ?? []);
  const whole = list.length === sharedList.length;
  const queue: QueueEntry[] = s.queue.flatMap((k) => { const t = byKey.get(k); return t ? [{ qid: ++qid, track: t }] : []; });
  usePlayer.getState().patch({
    track: (s.track_id && byKey.get(s.track_id)) || null,
    list, queue, shuffle: s.shuffle, repeat: s.repeat, contextLabel: s.label, playing: sharedPlaying(s), loading: false,
    order: whole ? s.order : list.map((_, i) => i), pos: whole ? s.pos : Math.max(0, list.findIndex((t) => (t.track_id || t.youtube_id) === s.track_id)),
  });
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
