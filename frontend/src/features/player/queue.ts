// "Up next": the user's queue, consumed before the list on Next. Every edit is a player control (a handover first
// when another device plays).
import type { LibraryItem } from "@/api";
import { usePlayer, type PlayerState, type QueueEntry } from "@/stores/playerStore";
import { control } from "./handover";
import { playTrack, pushHistory } from "./playback";

const state = () => usePlayer.getState();
const patch = (p: Partial<PlayerState>) => state().patch(p);

let qidSeq = 0;
const entry = (track: LibraryItem): QueueEntry => ({ qid: ++qidSeq, track });
export const enqueue = (track: LibraryItem) => control(() => patch({ queue: [...state().queue, entry(track)] }));
export const playNext = (track: LibraryItem) => control(() => patch({ queue: [entry(track), ...state().queue] }));
export const clearQueue = () => control(() => patch({ queue: [] }));
export const removeFromQueue = (index: number) => control(() => dropQueued(index));
const dropQueued = (index: number) => patch({ queue: state().queue.filter((_, i) => i !== index) });
/** Several entries at once (the selection bar): `next` gets the queue and gives it back changed. */
export const reorderQueueTo = (next: (q: QueueEntry[]) => QueueEntry[]) => control(() => patch({ queue: next(state().queue) }));
export function reorderQueue(from: number, to: number) {
  control(() => reorderHere(from, to));
}
function reorderHere(from: number, to: number) {
  const next = [...state().queue];
  const [moved] = next.splice(from, 1);
  if (!moved) return;
  next.splice(to, 0, moved);
  patch({ queue: next });
}
/** Click a queued row: take it out of the queue and play it now. */
export function playFromQueue(index: number) {
  control(() => playQueuedHere(index), true);
}
function playQueuedHere(index: number) {
  const queued = state().queue[index];
  if (!queued) return;
  dropQueued(index);
  pushHistory();
  playTrack(queued.track);
}

