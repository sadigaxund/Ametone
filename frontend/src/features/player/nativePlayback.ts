// The Android app's system media controls (lock screen, notification, headphones). An Android WebView shows nothing
// for navigator.mediaSession and may be stopped in the background, so the app adds a native plugin, AmetonePlayback
// (a foreground service with a MediaSession; ametone-android). This mirrors what mediaSession.ts tells the browser.
// Outside the app there is no plugin and every call here does nothing.

export interface NativeState {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  playing: boolean;
  position: number;
  duration: number;
}

type Action = { action: "play" | "pause" | "next" | "previous" | "seekto" | "stop" | "duck" | "unduck"; position?: number };

interface Plugin {
  update(state: NativeState): Promise<void>;
  stop(): Promise<void>;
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
  state = { ...state, ...patch };
  if (state.playing) closed = false;
  if (closed) return;
  // Play / pause goes at once: the system's buttons (headphones, lock screen) decide Play or Pause from what it was
  // last told, so a late word makes the next press do the wrong thing (owner, 2026-12-06). Other changes (a new
  // track's details, a seek) are gathered for 250 ms.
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

export function nativeStop() {
  sent = null;
  closed = true;
  void plugin()?.stop().catch(() => {});
}

/** The buttons on the lock screen, the notification and headphones. */
export function bindNative(on: Record<Action["action"], (position?: number) => void>) {
  const p = plugin();
  if (!p || bound) return;
  bound = true;
  void p.addListener("action", (a) => {
    if (a.action === "stop") closed = true; // the service is closing itself: the pause that follows sends nothing
    on[a.action]?.(a.position);
  });
}
