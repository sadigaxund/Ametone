// The connection for shared playback: opened, watched and opened again until the server is back (PLY-44).
import { useAway } from "@/api/away";
import { isPhoneLibrary, mediaUrl } from "@/api/server";
import type { ControlledState, SentMusic, SharedState } from "@/api";
import { deviceKind, deviceName } from "./device";
import { soundsHere } from "./engine";
import { bindEar, nativeListen } from "./nativePlayback";
import { notePress } from "./press";
import { playsSeparately, useSeparate } from "./separate";
import { onControl, startControlled } from "./controlled";
import { onControlled, startControlling } from "./controlling";
import { receiveMusic } from "./send";
import { beginAge, isOver, noteTime } from "./age";
import { useConfig } from "@/app/configStore";
import { AWAY_AFTER, retrying, serverAnswers } from "@/app/retry";
import { beginStream, freeze, me, onLibrary, onState, stopHere, useShared } from "./shared";

const WATCH_MS = 1000;
/** The server is heard at least every 15 s. */
const SILENT_MS = 40_000;
/** An attempt to connect that gets no answer is given up after this. */
const CONNECT_MS = 8000;
/** A short gap changes nothing on screen. */
const FREEZE_MS = 3000;

let es: EventSource | null = null;
/** What is done with each kind of message, also with one the app heard for the page. */
const handlers: Record<string, (text: string) => void> = {};
/** The app is in the background and nothing keeps it reachable: not connected until it is opened. */
let resting = false;
let heard = 0;
/** This server sends pings the page can hear, so silence means something. */
let pings = false;
let watching = false;
/** Connected before: at every later connection the server may be a newer one, so what it can do is asked again. */
let known = false;
/** Opens the connection again by the shared schedule; a short gap is not told to anyone. */
let broke = false;
const retry = retrying(() => { if (!useAway.getState().away) open(); }, true);
let freezing: ReturnType<typeof setTimeout> | undefined;

/** `localStorage["ametone.shared"]="off"`: this device plays on its own (tests of the solo player use it). */
function sharingOff(): boolean {
  try {
    return isPhoneLibrary() || localStorage.getItem("ametone.shared") === "off"; // the phone library plays here only
  } catch {
    return false;
  }
}

/** Connect (library mode only), and stay connected. */
export function startShared() {
  if (typeof EventSource === "undefined" || sharingOff()) return nativeListen("", "");
  open();
  if (watching) return;
  watching = true;
  startControlling();
  startControlled();
  bindEar((event, data) => handlers[event]?.(data), () => {
    resting = true;
    drop();
  }, () => {
    resting = false;
    if (!useAway.getState().away) open();
  });
  setInterval(watch, WATCH_MS);
  useAway.subscribe((s, prev) => {
    if (s.away && !prev.away) drop();
    else if (!s.away && prev.away) open();
  });
  useSeparate.subscribe((s, prev) => {
    if (s.on === prev.on) return;
    if (!s.on && soundsHere()) notePress(); // back among the others: what plays here takes the shared player over
    reopen();
    freeze();
  });
}

function open() {
  if (es || resting || sharingOff()) return;
  const q = new URLSearchParams({ device: me, name: deviceName(), kind: deviceKind() });
  const alone = playsSeparately();
  if (alone) { q.set("alone", "1"); q.set("takes", "1"); q.set("controls", "1"); }
  const url = mediaUrl(`/playback/events?${q}`);
  nativeListen(url, me);
  const mine = new EventSource(url);
  es = mine;
  heard = Date.now();
  pings = false;
  beginAge();
  let greeted = false;
  const on = (type: string, fn: (text: string) => void) => (handlers[type] = fn, mine.addEventListener(type, (e) => {
    if (mine !== es) return;
    heard = Date.now();
    if (broke) { broke = false; retry.ok(); serverAnswers(); }
    if (!greeted) {
      greeted = true;
      if (known) void useConfig.getState().load();
      known = true;
    }
    fn((e as MessageEvent<string>).data);
  }));
  on("state", (text) => {
    if (alone) return;
    const s = JSON.parse(text) as SharedState;
    noteTime(s.now);
    if (!useShared.getState().connected) {
      clearTimeout(freezing);
      beginStream();
      useShared.setState({ connected: true });
    }
    void onState(s);
  });
  on("library", (text) => onLibrary(JSON.parse(text) as { lost?: number; away?: boolean }));
  on("music", (text) => {
    const m = JSON.parse(text) as SentMusic;
    if (!isOver(m.now)) void receiveMusic(m);
  });
  on("control", (text) => {
    const m = JSON.parse(text) as Parameters<typeof onControl>[0];
    if (!isOver(m.now) || m.do === "hello" || m.do === "connect" || m.do === "leave") onControl(m);
  });
  on("controlled", (text) => onControlled(JSON.parse(text) as ControlledState));
  on("pause", (text) => { if ((JSON.parse(text) as { device: string }).device === me) void stopHere(); });
  on("ping", (text) => {
    pings = true;
    noteTime((JSON.parse(text) as { now?: number }).now);
  });
  mine.onerror = () => { if (mine === es) lost(); };
}

/** The connection broke: tried again, and only after a few missed tries is this device not connected. */
function lost() {
  broke = true;
  es?.close();
  es = null;
  if (retry.miss() >= AWAY_AFTER) down(0);
}

/** Not connected: the controls work on this device, and another device's player stands still on screen. */
function down(after = FREEZE_MS) {
  if (!useShared.getState().connected) return;
  useShared.setState({ connected: false });
  clearTimeout(freezing);
  freezing = setTimeout(freeze, after);
}

/** The server gave no answer: this connection is over, and the watch opens the next one. */
export function drop() {
  retry.ok();
  es?.close();
  es = null;
  down();
}

function reopen() {
  drop();
  open();
}

function watch() {
  if (useAway.getState().away || resting || retry.waiting) return; // opened when the server is back, or by the schedule
  const silent = Date.now() - heard;
  if (!es) lost();
  else if (es.readyState === EventSource.CONNECTING ? silent > CONNECT_MS : pings && silent > SILENT_MS) lost();
}

/** After a rename: reconnect so every device sees the new name. */
export const reconnectShared = () => void (watching && reopen());
