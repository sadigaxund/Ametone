// The Android app's media controls (lock screen, notification, headphones) through the native AmetonePlayback plugin,
// since a WebView has no navigator.mediaSession. Outside the app every call does nothing.

import { noteUse } from "./idleStop";

export interface NativeState {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  playing: boolean;
  position: number;
  duration: number;
  /** A study session: held through silence, and the page is woken when `duration` is reached. Every new title without it ends it. */
  session?: boolean;
  /** Previous and Next do something. */
  skip?: boolean;
}

type Action = { action: "play" | "pause" | "next" | "previous" | "seekto" | "stop"; position?: number };

interface Plugin {
  update(state: NativeState): Promise<void>;
  stop(): Promise<void>;
  /** Older apps lack it. */
  listen?(o: { url: string; device: string }): Promise<void>;
  addListener(event: "heard", cb: (m: { event: string; data: string }) => void): Promise<unknown>;
  addListener(event: "rest" | "back", cb: () => void): Promise<unknown>;
  addListener(event: "action", cb: (a: Action) => void): Promise<unknown>;
}

const plugin = () => (globalThis as { Capacitor?: { Plugins?: { AmetonePlayback?: Plugin } } }).Capacitor?.Plugins?.AmetonePlayback;

let state: NativeState = { title: "", artist: "", album: "", artwork: "", playing: false, position: 0, duration: 0 };
let bound = false;
let timer: ReturnType<typeof setTimeout> | undefined;

let sent: NativeState | null = null;
/** Closed from the notification (or swiped away): no updates, so no notification, until the next Play. */
let closed = false;
let sentAt = 0;

/** Android moves the position on its own while playing: send only real changes (track, play state, length, a seek). */
function changed(next: NativeState): boolean {
  if (!sent) return true;
  const { position, ...rest } = next;
  const { position: was, ...before } = sent;
  if (JSON.stringify(rest) !== JSON.stringify(before)) return true;
  const expected = was + (sent.playing ? (performance.now() - sentAt) / 1000 : 0);
  return Math.abs(position - expected) > 1.5;
}

/** Merge and send (at most every 250 ms, and only what Android cannot work out itself). */
export function nativeUpdate(patch: Partial<NativeState>) {
  const p = plugin();
  if (!p) return;
  state = { ...state, ...("title" in patch ? { session: false, skip: true } : {}), ...patch };
  if (state.playing) closed = false;
  if (closed) return;
  // Play and pause go at once: the system's buttons choose Play or Pause by what they were last told. Other changes are
  // gathered for 250 ms.
  if (sent && state.playing !== sent.playing) {
    clearTimeout(timer);
    timer = undefined;
    send(p);
    return;
  }
  if (timer) return;
  timer = setTimeout(() => {
    timer = undefined;
    send(p);
  }, 250);
}

function send(p: Plugin) {
  if (closed || !state.title || !changed(state)) return;
  sent = { ...state };
  sentAt = performance.now();
  void p.update(state).catch(() => {});
}

/** Where the page hears the other devices (empty: nowhere). Paused in the background, the app listens there itself. */
export const nativeListen = (url: string, device: string) => void plugin()?.listen?.({ url, device }).catch(() => {});

/** `heard`: what the app heard for this device while the page slept. `rest`: off screen and nothing plays or is held, so
 *  Android is about to cut the network. `back`: on screen again, or Play was pressed outside the page. */
export function bindEar(heard: (event: string, data: string) => void, rest: () => void, back: () => void) {
  const p = plugin();
  void p?.addListener("heard", (m) => heard(m.event, m.data));
  void p?.addListener("rest", rest);
  void p?.addListener("back", back);
}

export function nativeStop() {
  sent = null;
  closed = true;
  void plugin()?.stop().catch(() => {});
}

/** The buttons on the lock screen, the notification and headphones. */
let on: Record<Action["action"], (position?: number) => void>;
export function bindNative(handlers: typeof on) {
  const p = plugin();
  on = handlers; // the player's, or Study's while its sound plays
  if (!p || bound) return;
  bound = true;
  void p.addListener("action", (a) => {
    if (a.action === "stop") closed = true; // the service is closing itself: the pause that follows sends nothing
    if (noteUse()) return; // it only brought the fading sound back (Stop When Idle For)
    on[a.action]?.(a.position);
  });
}
