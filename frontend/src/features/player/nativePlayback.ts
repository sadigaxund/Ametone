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

type Action = { action: "play" | "pause" | "next" | "previous" | "seekto" | "stop"; position?: number };

interface Plugin {
  update(state: NativeState): Promise<void>;
  stop(): Promise<void>;
  addListener(event: "action", cb: (a: Action) => void): Promise<unknown>;
}

const plugin = () => (globalThis as { Capacitor?: { Plugins?: { AmetonePlayback?: Plugin } } }).Capacitor?.Plugins?.AmetonePlayback;

let state: NativeState = { title: "", artist: "", album: "", artwork: "", playing: false, position: 0, duration: 0 };
let bound = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Merge and send (at most every 250 ms: position updates come often). */
export function nativeUpdate(patch: Partial<NativeState>) {
  const p = plugin();
  if (!p) return;
  state = { ...state, ...patch };
  if (timer) return;
  timer = setTimeout(() => {
    timer = undefined;
    if (state.title) void p.update(state).catch(() => {});
  }, 250);
}

export function nativeStop() {
  void plugin()?.stop().catch(() => {});
}

/** The buttons on the lock screen, the notification and headphones. */
export function bindNative(on: Record<Action["action"], (position?: number) => void>) {
  const p = plugin();
  if (!p || bound) return;
  bound = true;
  void p.addListener("action", (a) => on[a.action]?.(a.position));
}
