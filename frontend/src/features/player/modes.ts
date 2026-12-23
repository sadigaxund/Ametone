// Shuffle and Repeat: switching them, and both going off when the player closes or after an hour without playing.
import { saveModes, usePlayer, type RepeatMode } from "@/stores/playerStore";
import { identityOrder, shuffledOrder } from "./order";

const KEY = "ametone.player.played";
const LAPSE_MS = 3600_000; // the hour of STALE_S in backend/ametone/playback.py
const state = () => usePlayer.getState();

function lastUsed(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

/** How long ago that was. */
export const idleMs = () => (lastUsed() ? Date.now() - lastUsed() : 0);

/** Something played, or a mode was chosen, at `at` (ms): the hour counts from the latest. */
export function noteUsed(at = Date.now()) {
  if (at <= lastUsed()) return;
  try {
    localStorage.setItem(KEY, String(Math.round(at)));
  } catch {
    /* storage blocked */
  }
}

/** On: the rest of the list is shuffled after the current track. Off: back to the list's own order. */
export function applyShuffle(on: boolean) {
  const { order, pos, list, track, repeat } = state();
  const n = list.length;
  const at = order.length === n && order[pos] !== undefined ? order[pos] : list.findIndex((x) => x.id === track?.id); // the list's own place
  saveModes(on, repeat);
  if (at < 0) state().patch({ shuffle: on });
  else state().patch({ shuffle: on, historyPos: [], ...(on ? { order: shuffledOrder(n, at), pos: 0 } : { order: identityOrder(n), pos: at }) });
}

export function applyRepeat(repeat: RepeatMode) {
  saveModes(state().shuffle, repeat);
  state().patch({ repeat });
}

export function modesOff() {
  if (state().shuffle) applyShuffle(false);
  if (state().repeat !== "off") applyRepeat("off");
}

/** Both off once nothing has played for an hour; the track, its position and the list stay. */
export function lapseModes() {
  const { playing, shuffle, repeat } = state();
  if (playing) return noteUsed();
  if (!shuffle && repeat === "off") return;
  const at = lastUsed();
  if (!at) noteUsed();
  else if (Date.now() - at > LAPSE_MS) modesOff();
}

let started = false;
export function startModes() {
  if (started) return;
  started = true;
  lapseModes();
  usePlayer.subscribe((s, prev) => { if (s.playing !== prev.playing) noteUsed(); });
  setInterval(lapseModes, 60_000);
}

// A hot update would add a second timer, so reload instead (dev only).
if (import.meta.hot) import.meta.hot.dispose(() => location.reload());
