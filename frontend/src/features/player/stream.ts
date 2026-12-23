// The connection for shared playback: opened, watched and opened again until the server is back (PLY-44).
import { useAway } from "@/api/away";
import { isPhoneLibrary, mediaUrl } from "@/api/server";
import type { ControlledState, SentMusic, SharedState } from "@/api";
import { deviceKind, deviceName } from "./device";
import { soundsHere } from "./engine";
import { nativeReachable } from "./nativePlayback";
import { notePress } from "./press";
import { playsSeparately, useSeparate } from "./separate";
import { onControl, startControlled } from "./controlled";
import { onControlled, startControlling } from "./controlling";
import { receiveMusic } from "./send";
import { beginStream, freeze, me, onLibrary, onState, stopHere, useShared } from "./shared";

const WATCH_MS = 5000;
/** The server is heard at least every 15 s. */
const SILENT_MS = 40_000;
/** An attempt to connect that gets no answer is given up after this. */
const CONNECT_MS = 15_000;
/** A short gap changes nothing on screen. */
const FREEZE_MS = 3000;

let es: EventSource | null = null;
let heard = 0;
/** This server sends pings the page can hear, so silence means something. */
let pings = false;
let watching = false;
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
  if (typeof EventSource === "undefined" || sharingOff()) return;
  open();
  if (watching) return;
  watching = true;
  startControlling();
  startControlled();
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
  window.addEventListener("online", reopen);
}

function open() {
  if (es || sharingOff()) return;
  const q = new URLSearchParams({ device: me, name: deviceName(), kind: deviceKind() });
  const alone = playsSeparately();
  nativeReachable(alone);
  if (alone) { q.set("alone", "1"); q.set("takes", "1"); q.set("controls", "1"); }
  const mine = new EventSource(mediaUrl(`/playback/events?${q}`));
  es = mine;
  heard = Date.now();
  pings = false;
  const on = (type: string, fn: (text: string) => void) => mine.addEventListener(type, (e) => {
    if (mine !== es) return;
    heard = Date.now();
    fn((e as MessageEvent<string>).data);
  });
  on("state", (text) => {
    if (alone) return;
    if (!useShared.getState().connected) {
      clearTimeout(freezing);
      beginStream();
      useShared.setState({ connected: true });
    }
    void onState(JSON.parse(text) as SharedState);
  });
  on("library", (text) => onLibrary(JSON.parse(text) as { lost?: number; away?: boolean }));
  on("music", (text) => void receiveMusic(JSON.parse(text) as SentMusic));
  on("control", (text) => onControl(JSON.parse(text) as Parameters<typeof onControl>[0]));
  on("controlled", (text) => onControlled(JSON.parse(text) as ControlledState));
  on("pause", (text) => { if ((JSON.parse(text) as { device: string }).device === me) void stopHere(); });
  on("ping", () => { pings = true; });
  mine.onerror = () => { if (mine === es) down(); };
}

/** Not connected: the controls work on this device, and another device's player stands still on screen. */
function down() {
  if (!useShared.getState().connected) return;
  useShared.setState({ connected: false });
  clearTimeout(freezing);
  freezing = setTimeout(freeze, FREEZE_MS);
}

/** The server gave no answer: this connection is over, and the watch opens the next one. */
export function drop() {
  es?.close();
  es = null;
  down();
}

function reopen() {
  drop();
  open();
}

function watch() {
  if (useAway.getState().away) return; // opened when the server is back
  const silent = Date.now() - heard;
  if (!es || es.readyState === EventSource.CLOSED) reopen();
  else if (es.readyState === EventSource.CONNECTING ? silent > CONNECT_MS : pings && silent > SILENT_MS) reopen();
}

/** After a rename: reconnect so every device sees the new name. */
export const reconnectShared = () => void (watching && reopen());
