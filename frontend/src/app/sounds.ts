// Everything that sounds reports here (PLY-67): who gives way to whom, and in the Android app the sound of the system,
// so a call or another music app pauses each of them.
import { create } from "zustand";
import { APP_BUILD } from "@/app/appBuild";
import { silentLoop } from "@/util/silentLoop";

export type Sound = "player" | "preview" | "phone" | "study" | "background";

/** What each pauses as it starts. Background Sound pauses nothing: it waits while any other sounds (`othersSound`). */
const PAUSES: Record<Sound, Sound[]> = {
  player: ["phone", "preview", "study"],
  preview: ["player", "phone"],
  phone: ["player", "preview"],
  study: ["player", "phone", "preview"],
  background: [],
};

interface Part {
  /** Another one starts. */
  giveWay(to: Sound): void;
  /** Made without a media element, which the system does not see: a call came, and it is over. */
  call?: { pause(): void; resume(): void; when?(): boolean };
}

const parts = new Map<Sound, Part>();
export const addSound = (name: Sound, part: Part) => void parts.set(name, part);

interface State {
  on: Sound[];
  /** Study has the ears, also while it is silent. */
  reserved: boolean;
  /** The system took the sound away: a call, another music app. */
  away: boolean;
}
export const useSounds = create<State>(() => ({ on: [], reserved: false, away: false }));

/** Background Sound waits for these; the player says itself whether it plays, also on another device. */
export const othersSound = (s = useSounds.getState()) => s.reserved || s.on.some((n) => n !== "background" && n !== "player");
export const reserveSound = (reserved: boolean) => { if (useSounds.getState().reserved !== reserved) useSounds.setState({ reserved }); };
/** Short sounds (the bell, the drop) are not made while the system has the sound. */
export const soundAway = () => useSounds.getState().away;

/** All that `name` pauses goes quiet. */
export const quietFor = (name: Sound) => PAUSES[name].forEach((n) => parts.get(n)?.giveWay(name));

export function soundStarts(name: Sound) {
  const { on, away } = useSounds.getState();
  if (away && !resuming) held.clear();
  useSounds.setState({ on: on.includes(name) ? on : [...on, name], away: false });
  quietFor(name);
  holdSystem();
}

export function soundStops(name: Sound) {
  if (!calling) held.delete(name);
  const { on } = useSounds.getState();
  if (on.includes(name)) useSounds.setState({ on: on.filter((n) => n !== name) });
  holdSystem();
}

const PHONE = /Android|iPhone|iPad/i.test(navigator.userAgent);
/** A media element the system pauses by itself: notice a pause that did not come from the app. */
export function watchElement(el: HTMLAudioElement): HTMLAudioElement {
  if (!PHONE) return el;
  let ours = false;
  const pause = el.pause.bind(el);
  el.pause = () => { ours ||= !el.paused; pause(); };
  el.addEventListener("pause", () => {
    if (!ours && !el.ended && el.paused) useSounds.setState({ away: true });
    ours = false;
  });
  return el;
}

// ---- The system's sound, for what is not a media element: a silent one plays beside it (Android app only) ----
let holder: HTMLAudioElement | null = null;
let holding = false; // the app wants it playing
let calling = false, resuming = false;
const held = new Set<Sound>(); // paused by the system, to go on after it

function holdSystem() {
  if (!APP_BUILD || calling) return;
  const need = useSounds.getState().on.some((n) => {
    const { call } = parts.get(n) ?? {};
    return !!call && (call.when?.() ?? true);
  });
  if (need === holding) return;
  holding = need;
  if (!need) return holder?.pause();
  if (!holder) {
    holder = new Audio(silentLoop());
    holder.loop = true;
    holder.addEventListener("pause", taken);
    holder.addEventListener("play", given);
  }
  void holder.play().catch(() => (holding = false));
}

function taken() {
  if (!holding || !holder!.paused) return;
  holding = false;
  useSounds.setState({ away: true });
  calling = true;
  for (const n of useSounds.getState().on) {
    const { call } = parts.get(n) ?? {};
    if (!call) continue;
    held.add(n);
    call.pause();
  }
  calling = false;
}

function given() {
  if (holding || holder!.paused) return;
  holding = true;
  useSounds.setState({ away: false });
  resuming = true;
  for (const n of held) parts.get(n)?.call?.resume();
  resuming = false;
  held.clear();
  // What went on reports itself within this time; with nothing to go on the sound is let go again.
  setTimeout(holdSystem, 5000);
}
