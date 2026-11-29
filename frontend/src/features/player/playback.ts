// Player actions (the public surface for the Library view). State lives in `usePlayer`.
import { setFavorite, type LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { queryClient } from "@/app/queryClient";
import { usePlayer, type PlayerState, type QueueEntry } from "@/stores/playerStore";
import { getAudio, loadTrack, seekAudio } from "./engine";

const state = () => usePlayer.getState();
const patch = (p: Partial<PlayerState>) => state().patch(p);

/** `playById`: load and start a track, keeping the current list context. */
export function playTrack(track: LibraryItem) {
  loadTrack(track, { autoplay: true });
}

/** Start a list (filtered list, playlist, hero "Play all") at `startIndex`; prev/next step through it. */
export function playList(tracks: LibraryItem[], startIndex = 0, contextLabel = "") {
  const track = tracks[startIndex];
  if (!track) return;
  patch({ list: tracks, contextLabel });
  playTrack(track);
}

/** Row click (`libTogglePlay`): pause/resume the playing row, otherwise start it in its list. */
export function toggleTrack(tracks: LibraryItem[], index: number, contextLabel = "") {
  const track = tracks[index];
  if (!track) return;
  if (state().track?.id === track.id) togglePlay();
  else playList(tracks, index, contextLabel);
}

/** Transport play/pause. With nothing loaded it starts the first track of the current list. */
export function togglePlay() {
  const { track, list } = state();
  if (!track) {
    if (list[0]) playTrack(list[0]);
    return;
  }
  const el = getAudio();
  if (el.paused) void el.play().catch(() => {});
  else el.pause();
}

/** Forward steps drain the queue first, then wrap within the list; backwards wraps to the end. */
export function step(delta: 1 | -1) {
  const { queue, list, track } = state();
  if (delta > 0 && queue.length) {
    const [next, ...rest] = queue;
    patch({ queue: rest });
    if (next) playTrack(next.track);
    return;
  }
  if (!list.length) return;
  let i = list.findIndex((x) => x.id === track?.id);
  if (i < 0) i = delta > 0 ? -1 : 0;
  i = (i + delta + list.length) % list.length;
  const next = list[i];
  if (next) playTrack(next);
}

/** OS "previous track": restart when past 3 s, else step back. */
export function previousOrRestart() {
  if (getAudio().currentTime > 3) seekAudio(0);
  else step(-1);
}

export const seek = seekAudio;

// ---- Queue ("Up next") ----
let qidSeq = 0;
const entry = (track: LibraryItem): QueueEntry => ({ qid: ++qidSeq, track });
export const enqueue = (track: LibraryItem) => patch({ queue: [...state().queue, entry(track)] });
export const playNext = (track: LibraryItem) => patch({ queue: [entry(track), ...state().queue] });
export const clearQueue = () => patch({ queue: [] });
export const removeFromQueue = (index: number) =>
  patch({ queue: state().queue.filter((_, i) => i !== index) });
export function reorderQueue(from: number, to: number) {
  const next = [...state().queue];
  const [moved] = next.splice(from, 1);
  if (!moved) return;
  next.splice(to, 0, moved);
  patch({ queue: next });
}
/** Click a queued row: take it out of the queue and play it now. */
export function playFromQueue(index: number) {
  const queued = state().queue[index];
  if (!queued) return;
  removeFromQueue(index);
  playTrack(queued.track);
}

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
