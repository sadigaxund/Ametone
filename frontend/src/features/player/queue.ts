// "Up next": the user's queue, consumed before the list on Next. Every edit is a player control (a handover first
// when another device plays).
import type { LibraryItem } from "@/api";
import { usePlayer, type PlayerState, type QueueEntry } from "@/stores/playerStore";
import { drive, queueThere } from "./controlling";
import { control } from "./handover";
import { playTrack, pushHistory } from "./playback";

const state = () => usePlayer.getState();
const patch = (p: Partial<PlayerState>) => state().patch(p);

let qidSeq = 0;
const entry = (track: LibraryItem): QueueEntry => ({ qid: ++qidSeq, track });
/** Every change of the queue: here, or on the device this one controls. */
const edit = (next: (q: QueueEntry[]) => QueueEntry[]) =>
  control(() => patch({ queue: next(state().queue) }), undefined, () => queueThere(next(state().queue).map((e) => e.track)));
export const enqueue = (track: LibraryItem) => edit((q) => [...q, entry(track)]);
export const playNext = (track: LibraryItem) => edit((q) => [entry(track), ...q]);
export const clearQueue = () => edit(() => []);
export const removeFromQueue = (index: number) => edit((q) => q.filter((_, i) => i !== index));
const dropQueued = (index: number) => patch({ queue: state().queue.filter((_, i) => i !== index) });
/** Several entries at once (the selection bar): `next` gets the queue and gives it back changed. */
export const reorderQueueTo = edit;
/** Click a queued row: take it out of the queue and play it now. */
export function playFromQueue(index: number) {
  control(() => playQueuedHere(index), true, () => drive({ do: "playQueued", index }));
}
function playQueuedHere(index: number) {
  const queued = state().queue[index];
  if (!queued) return;
  dropQueued(index);
  pushHistory();
  playTrack(queued.track);
}

