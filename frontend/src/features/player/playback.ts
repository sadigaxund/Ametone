import { GUEST } from "@/app/guest";
import { guestHeart } from "@/features/guest/hearts";
// Player actions (the public surface for the Library view). State lives in `usePlayer`.
import { setFavorite, type LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { queryClient } from "@/app/queryClient";
import { saveModes, usePlayer, type PlayerState } from "@/stores/playerStore";
import { HISTORY_MAX, identityOrder, shuffledOrder, startOrder } from "./order";
import { getAudio, loadTrack, seekAudio } from "./engine";
import { control, handoverBusy } from "./handover";
import { audibleIntent, softPause, softPlay } from "./fade";
import { needsTakeover } from "./shared";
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
  const { track, history } = state();
  if (track) patch({ history: [...history, track].slice(-HISTORY_MAX) });
}

const currentIndex = () => {
  const { list, track } = state();
  return list.findIndex((x) => x.id === track?.id);
};

/**
 * Start a list (filtered list, playlist, header Play) at `startIndex`; prev/next step through it in the play order
 * (the list's own order, or a shuffle fixed for this pass). `shuffle` switches Shuffle on or off for this start.
 */
export function playList(tracks: LibraryItem[], startIndex = 0, contextLabel = "", opts: { shuffle?: boolean } = {}) {
  control(() => playListHere(tracks, startIndex, contextLabel, opts), true);
}

function playListHere(tracks: LibraryItem[], startIndex: number, contextLabel: string, opts: { shuffle?: boolean }) {
  const shuffle = opts.shuffle ?? state().shuffle;
  const track = tracks[startIndex];
  if (!track) return;
  pushHistory();
  if (opts.shuffle !== undefined) saveModes(shuffle, state().repeat);
  patch({ list: tracks, contextLabel, shuffle, ...startOrder(tracks.length, startIndex, shuffle) });
  playTrack(track);
}

/** Header Shuffle: Shuffle on, starting at a random track of the list. */
export function playShuffled(tracks: LibraryItem[], contextLabel = "") {
  if (!tracks.length) return;
  playList(tracks, Math.floor(Math.random() * tracks.length), contextLabel, { shuffle: true });
}

/** Row click (`libTogglePlay`): pause/resume the playing row, otherwise start it in its list. */
export function toggleTrack(tracks: LibraryItem[], index: number, contextLabel = "") {
  const track = tracks[index];
  if (!track) return;
  if (state().track?.id === track.id) togglePlay();
  else playList(tracks, index, contextLabel);
}

/** Transport play/pause. With nothing loaded it starts the current list at its first track. */
export function togglePlay() {
  // Another device plays: this press moves the focus here, playing or paused as the opposite of now.
  if (needsTakeover() && !handoverBusy()) return control(() => {}, !state().playing);
  control(togglePlayHere); // now, or right after a takeover that is still running
}

function togglePlayHere() {
  const { track, list } = state();
  if (!track) {
    if (list.length) playList(list, 0, state().contextLabel);
    return;
  }
  const el = getAudio();
  if (audibleIntent(el)) softPause(el);
  else softPlay(el);
}

/**
 * Close the player: the sound stops and the track, its list, the queue and what was heard are cleared, so nothing
 * shows (no island, no bar) and the logo rests. At the end of the list, or swiped away on a phone.
 */
export function closePlayer() {
  const el = getAudio();
  el.pause();
  el.removeAttribute("src");
  el.load(); // lets go of the stream
  patch({ track: null, playing: false, loading: false, list: [], contextLabel: "", queue: [], order: [], pos: 0, history: [], expanded: false });
  usePlayerTime.setState({ currentTime: 0, duration: 0 });
  clearResume();
  nativeStop();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
  }
}

/**
 * Next (`delta` 1) drains the queue first, then follows the play order. At the end: Repeat starts a new pass (a
 * fresh shuffle when Shuffle is on), otherwise playback stops. `auto` is the end of a track: Repeat One replays it.
 * Previous (`delta` -1) walks back through what was heard, then through the order.
 */
export function step(delta: 1 | -1, auto = false) {
  // The end of a track only happens where the sound is; a press elsewhere takes over first.
  if (auto) stepHere(delta, true);
  else control(() => stepHere(delta, false), true);
}

function stepHere(delta: 1 | -1, auto: boolean) {
  const { queue, list, order, pos, repeat, shuffle, history } = state();
  if (delta > 0) {
    if (auto && repeat === "one" && state().track) {
      seekAudio(0);
      void getAudio().play().catch(() => {});
      return;
    }
    if (queue.length) {
      const [next, ...rest] = queue;
      pushHistory();
      patch({ queue: rest });
      if (next) playTrack(next.track);
      return;
    }
    if (!list.length) return;
    // The order can be stale (a queued track played, or the list changed): continue from the current track.
    let at = order[pos] === currentIndex() ? pos : Math.max(0, order.indexOf(currentIndex()));
    let nextOrder = order.length === list.length ? order : identityOrder(list.length);
    if (at + 1 >= nextOrder.length) {
      if (repeat === "off") {
        // The list ran out by itself: the player closes (owner, 2026-12-06), so the island goes and the logo rests.
        if (auto) closePlayer();
        return;
      }
      nextOrder = shuffle ? shuffledOrder(list.length, null, currentIndex()) : identityOrder(list.length);
      at = -1;
    }
    const next = list[nextOrder[at + 1]!];
    if (!next) return;
    pushHistory();
    patch({ order: nextOrder, pos: at + 1 });
    playTrack(next);
    return;
  }
  if (history.length) {
    const prev = history[history.length - 1]!;
    const idx = list.findIndex((x) => x.id === prev.id);
    patch({ history: history.slice(0, -1), ...(idx >= 0 && order.includes(idx) ? { pos: order.indexOf(idx) } : {}) });
    playTrack(prev);
    return;
  }
  if (!list.length) return;
  const at = Math.max(0, order.indexOf(currentIndex()));
  const back = at > 0 ? at - 1 : repeat === "all" ? order.length - 1 : -1;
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
    if (getAudio().currentTime > 3) seekAudio(0);
    else stepHere(-1, false);
  }, true);
}

/** Shuffle on: the rest of the list is shuffled after the current track. Off: back to the list's own order. */
export function setShuffle(on: boolean) {
  control(() => setShuffleHere(on));
}
function setShuffleHere(on: boolean) {
  const cur = currentIndex();
  const n = state().list.length;
  saveModes(on, state().repeat);
  if (cur < 0) patch({ shuffle: on });
  else patch({ shuffle: on, ...(on ? { order: shuffledOrder(n, cur), pos: 0 } : { order: identityOrder(n), pos: cur }) });
}

/** Repeat: off, then the whole list, then the current track. */
export function cycleRepeat() {
  control(cycleRepeatHere);
}
function cycleRepeatHere() {
  const next = ({ off: "all", all: "one", one: "off" } as const)[state().repeat];
  saveModes(state().shuffle, next);
  patch({ repeat: next });
}

export const seek = (seconds: number) => control(() => seekAudio(seconds));

export { clearQueue, enqueue, playFromQueue, playNext, removeFromQueue, reorderQueue } from "./queue";

// ---- Sleep timer ----
let sleepTimer: ReturnType<typeof setTimeout> | null = null;

export function setSleep(mode: "off" | number | "eot") {
  if (sleepTimer) clearTimeout(sleepTimer);
  sleepTimer = null;
  patch({ sleep: mode, sleepEndsAt: typeof mode === "number" ? Date.now() + mode * 60 * 1000 : null });
  if (typeof mode === "number") {
    sleepTimer = setTimeout(() => {
      getAudio().pause();
      setSleep("off");
    }, mode * 60 * 1000);
  }
}

// ---- Favorites / library sync ----
const mapTrack = (t: LibraryItem, id: number, fn: (t: LibraryItem) => LibraryItem) => (t.id === id ? fn(t) : t);

/** Apply a change to every copy of a track the player holds (current, list, queue). */
export function updateTrack(id: number, fn: (t: LibraryItem) => LibraryItem) {
  const s = state();
  patch({
    track: s.track ? mapTrack(s.track, id, fn) : null,
    list: s.list.map((t) => mapTrack(t, id, fn)),
    queue: s.queue.map((e) => ({ ...e, track: mapTrack(e.track, id, fn) })),
  });
}

/**
 * Call after the library list is (re)fetched: refreshes the player's copies (favorite, play stats,
 * updated_at) and drops queued tracks that no longer exist. A playing track that was deleted keeps
 * playing, like the legacy player.
 */
export function syncLibrary(items: LibraryItem[]) {
  const byId = new Map(items.map((t) => [t.id, t]));
  const s = state();
  patch({
    track: s.track ? (byId.get(s.track.id) ?? s.track) : null,
    list: s.list.map((t) => byId.get(t.id) ?? t),
    queue: s.queue.flatMap((e) => { const t = byId.get(e.track.id); return t ? [{ ...e, track: t }] : []; }),
  });
}

/** Optimistic favorite toggle with rollback (`toggleFavorite`). Defaults to the playing track. */
export async function toggleFavorite(track: LibraryItem | null = state().track) {
  if (!track) return;
  if (GUEST) return void guestHeart(track); // a guest's heart counts on the link, never on the owner's Favorites
  const next = !track.favorite;
  updateTrack(track.id, (t) => ({ ...t, favorite: next }));
  try {
    await setFavorite(track.id, next);
    void queryClient.invalidateQueries({ queryKey: ["library"] });
  } catch {
    updateTrack(track.id, (t) => ({ ...t, favorite: !next }));
    toastError("Could not update favorite");
  }
}
