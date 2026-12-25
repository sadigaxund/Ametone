// Player actions (the public surface for the Library view). State lives in `usePlayer`.
import { sessionHolds } from "@/app/sessionGate";
import { isHere } from "@/features/offline/useStoredIds";
import type { LibraryItem } from "@/api";
import { saveModes, usePlayer, type PlayerState } from "@/stores/playerStore";
import { HISTORY_MAX, identityOrder, placeIn, shuffledOrder, startOrder } from "./order";
import { audioPosition, borrowed, dropLoad, getAudio, loadTrack, seekAudio, setBorrowed } from "./engine";
import { control, handoverBusy } from "./handover";
import { controlling } from "./controlState";
import { drive, endControl, playThere } from "./controlling";
import { audibleIntent, softPause, softPlay } from "./fade";
import { applyRepeat, applyShuffle, modesOff, noteUsed } from "./modes";
import { notePress } from "./press";
import { me, needsTakeover, noteClosedAway, onClosed, useShared } from "./shared";
import { postShared } from "@/api";
import { nativeStop } from "./nativePlayback";
import { clearResume } from "./resume";
import { usePlayerTime } from "@/stores/playerStore";

const state = () => usePlayer.getState();
const patch = (p: Partial<PlayerState>) => state().patch(p);

/** `playById`: load and start a track, keeping the current list context. */
export function playTrack(track: LibraryItem) {
  loadTrack(track, { autoplay: true });
}

/** Remember the current track before moving away from it (Previous walks back through these). */
export function pushHistory() {
  const { track, history, historyPos, pos } = state();
  if (track) patch({ history: [...history, track].slice(-HISTORY_MAX), historyPos: [...historyPos, pos].slice(-HISTORY_MAX) });
}

const currentIndex = () => {
  const { list, track } = state();
  return list.findIndex((x) => x.id === track?.id);
};

/** Start a list at `startIndex`; previous and next follow the play order (the list's, or a shuffle fixed for this pass).
 *  `shuffle` switches Shuffle on or off for this start. */
export function playList(tracks: LibraryItem[], startIndex = 0, contextLabel = "", opts: { shuffle?: boolean } = {}) {
  control(() => playListHere(tracks, startIndex, contextLabel, opts), true, () => playThere(tracks, startIndex, contextLabel, opts.shuffle));
}

/** Its file is not found and this device has no copy: a list goes on without it (LIB-62). */
const gone = (t: LibraryItem) => !!t.missing && !isHere(t.id);

function playListHere(all: LibraryItem[], from: number, contextLabel: string, opts: { shuffle?: boolean }) {
  const shuffle = opts.shuffle ?? state().shuffle;
  const track = [...all.slice(from), ...all.slice(0, from)].find((t) => !gone(t));
  const tracks = all.some(gone) ? all.filter((t) => !gone(t)) : all;
  const startIndex = track ? tracks.indexOf(track) : 0;
  if (!track) return;
  if (state().track?.id !== track.id) pushHistory();
  if (opts.shuffle !== undefined) saveModes(shuffle, state().repeat);
  patch({ list: tracks, contextLabel, shuffle, historyPos: [], ...startOrder(tracks.length, startIndex, shuffle) });
  playTrack(track);
}

/** Header Shuffle: Shuffle on, starting at a random track of the list. */
export function playShuffled(tracks: LibraryItem[], contextLabel = "") {
  if (!tracks.length) return;
  playList(tracks, Math.floor(Math.random() * tracks.length), contextLabel, { shuffle: true });
}

/** Row click: the track starts from its beginning in its list, also when it is the loaded one. */
export function playRow(tracks: LibraryItem[], index: number, contextLabel = "") {
  if (tracks[index]) playList(tracks, index, contextLabel);
}

/** Transport play/pause. With nothing loaded it starts the current list at its first track. */
export function togglePlay() {
  if (controlling()) return drive({ do: "toggle", playing: !state().playing });
  if (!state().playing && sessionHolds(togglePlay)) return;
  // Another device's player is shown: this press moves the focus here, playing or paused as the opposite of now.
  if ((needsTakeover() || borrowed()) && !handoverBusy()) return control(() => {}, !state().playing);
  control(togglePlayHere); // now, or right after a takeover that is still running
}

function togglePlayHere() {
  if (borrowed() && state().track) return control(() => {}, true);
  const { track, list } = state();
  if (!track) {
    if (list.length) playList(list, 0, state().contextLabel);
    return;
  }
  const el = getAudio();
  if (audibleIntent(el)) softPause(el);
  else {
    notePress();
    softPlay(el);
  }
}

/** Close the player: the sound stops, and the track, its list, the queue and the history are cleared. */
export function closePlayer() {
  endControl(true); // the controlled device closes too
  closeHere();
  // Every device closes too, and none brings the track back on its next start (the server's room keeps `closed`).
  if (useShared.getState().connected) void postShared("close", { device: me });
  else noteClosedAway();
}
onClosed(closeHere);

function closeHere() {
  dropLoad();
  setBorrowed(false);
  const el = getAudio();
  el.pause();
  el.removeAttribute("src");
  el.load(); // lets go of the stream
  patch({ track: null, playing: false, loading: false, list: [], contextLabel: "", queue: [], order: [], pos: 0, history: [], historyPos: [], expanded: false });
  usePlayerTime.setState({ currentTime: 0, duration: 0 });
  clearResume();
  modesOff();
  nativeStop();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
  }
}

/** Whether another track follows this one's end: the queue, the rest of the order, or Repeat All. Not Repeat One, nor the
 *  end of the list. For Crossfade. */
export function hasNextAuto(): boolean {
  const { queue, list, order, pos, repeat, track } = state();
  if (!track || repeat === "one") return false;
  if (queue.length) return true;
  if (!list.length) return false;
  if (repeat !== "off") return true;
  const at = placeIn(order, pos, currentIndex(), list.length);
  return at + 1 < (order.length === list.length ? order.length : list.length);
}

/** Next plays the queue first, then the order; at the end Repeat starts a new pass, else playback stops. `auto`: a track
 *  ended, so Repeat One replays it. Previous walks back through what was heard, then the order. */
export function step(delta: 1 | -1, auto = false) {
  // The end of a track only happens where the sound is; a press elsewhere takes over first.
  if (auto) stepHere(delta, true);
  else control(() => stepHere(delta, false), true, () => drive({ do: "step", delta }));
}

function stepHere(delta: 1 | -1, auto: boolean, left = state().list.length + state().queue.length) {
  const { queue, list, order, pos, repeat, shuffle, history, historyPos } = state();
  if (delta > 0) {
    if (auto && repeat === "one" && state().track) {
      seekAudio(0);
      void getAudio().play().catch(() => {});
      return;
    }
    if (queue.length) {
      const [next, ...rest] = queue;
      if (next && gone(next.track)) {
        patch({ queue: rest });
        return stepHere(delta, auto, left - 1);
      }
      pushHistory();
      patch({ queue: rest });
      if (next) playTrack(next.track);
      return;
    }
    if (!list.length) return;
    let at = placeIn(order, pos, currentIndex(), list.length);
    let nextOrder = order.length === list.length ? order : identityOrder(list.length);
    if (at + 1 >= nextOrder.length) {
      if (repeat === "off") {
        // The list ran out by itself: the player closes, so the island goes and the logo rests.
        if (auto) closePlayer();
        return;
      }
      nextOrder = shuffle ? shuffledOrder(list.length, null, currentIndex()) : identityOrder(list.length);
      at = -1;
    }
    // Files that went missing while the list plays are stepped over.
    while (left-- > 0 && at + 2 < nextOrder.length && gone(list[nextOrder[at + 1]!]!)) at++;
    const next = list[nextOrder[at + 1]!];
    if (!next) return;
    pushHistory();
    patch({ order: nextOrder, pos: at + 1, ...(nextOrder === order ? {} : { historyPos: [] }) });
    playTrack(next);
    return;
  }
  if (history.length) {
    const prev = history[history.length - 1]!;
    const was = order.length === list.length ? historyPos[historyPos.length - 1] : undefined;
    const idx = order.indexOf(list.findIndex((x) => x.id === prev.id));
    patch({ history: history.slice(0, -1), historyPos: historyPos.slice(0, -1), pos: was ?? (idx >= 0 ? idx : pos) });
    playTrack(prev);
    return;
  }
  if (!list.length) return;
  const at = placeIn(order, pos, currentIndex(), list.length);
  const back = order[at] !== currentIndex() ? at : at > 0 ? at - 1 : repeat === "all" ? order.length - 1 : -1;
  if (back < 0) {
    seekAudio(0);
    return;
  }
  patch({ pos: back });
  const prev = list[order[back]!];
  if (prev) playTrack(prev);
}

/** Previous button and the OS "previous track": past 3 s, back to the start; a second press goes back a track. */
export function previousOrRestart() {
  control(() => {
    if (audioPosition() > 3) seekAudio(0);
    else stepHere(-1, false);
  }, true, () => drive({ do: "previous" }));
}

/** Shuffle on: the rest of the list is shuffled after the current track. Off: back to the list's own order. */
export function setShuffle(on: boolean) {
  control(() => setShuffleHere(on), undefined, () => drive({ do: "shuffle", on }));
}
function setShuffleHere(on: boolean) {
  noteUsed();
  applyShuffle(on);
}

/** Repeat: off, then the whole list, then the current track. */
export function cycleRepeat() {
  control(cycleRepeatHere, undefined, () => drive({ do: "repeat", repeat: nextRepeat() }));
}
const nextRepeat = () => ({ off: "all", all: "one", one: "off" } as const)[state().repeat];
function cycleRepeatHere() {
  const next = nextRepeat();
  noteUsed();
  applyRepeat(next);
}

/** With another device's track on screen only the shown position moves; Play loads the track there. */
export const seek = (seconds: number) => control(() => {
  if (borrowed()) usePlayerTime.setState({ currentTime: Math.max(0, seconds) });
  else seekAudio(seconds);
}, undefined, () => drive({ do: "seek", position: Math.max(0, seconds) }));

export { clearQueue, enqueue, playFromQueue, playNext, removeFromQueue } from "./queue";

export { setSleep } from "./sleep";
export { syncLibrary, toggleFavorite, updateEverywhere, updateTrack } from "./trackSync";
