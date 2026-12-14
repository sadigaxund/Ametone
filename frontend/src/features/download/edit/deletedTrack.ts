// A track that goes to the Trash leaves the editor, without a question (NAV-6).
import type { LibraryItem } from "@/api";
import { queryClient } from "@/app/queryClient";
import { useEditTrack } from "@/stores/editTrack";
import { endReview, useReviewQueue } from "@/stores/reviewQueue";
import { leaveEdit } from "./editMode";

/** The edit of this track ends. */
export function endEditOf(id: number) {
  if (useEditTrack.getState().editing?.detail.id !== id) return;
  const q = useReviewQueue.getState();
  if (q.ids[q.at] === id) endReview();
  leaveEdit();
}

type Lib = { items: LibraryItem[] };
const has = (d: Lib | undefined, id: number) => !!d?.items.some((t) => t.id === id);

// Deleted on another device: the open track was in the list, and the server's next list is without it.
let listed = 0;
const note = (id: number | undefined) => { if (id && has(queryClient.getQueryData<Lib>(["library"]), id)) listed = id; };
useEditTrack.subscribe((s) => note(s.editing?.detail.id));
queryClient.getQueryCache().subscribe((e) => {
  if (e.type !== "updated" || e.action.type !== "success" || e.query.queryKey.length !== 1 || e.query.queryKey[0] !== "library") return;
  const id = useEditTrack.getState().editing?.detail.id;
  if (id && listed === id && !e.action.manual && !has(e.query.state.data as Lib, id)) endEditOf(id);
  else note(id);
});
