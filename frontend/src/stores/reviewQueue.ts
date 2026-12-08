// Review One by One (owner, 2026-12-08, mock I3): picked tracks open in the editor one after another, "Reviewing 2 of
// 5", Skip or Save moving to the next; Cancel, or the last one, goes back to where it started.
import { create } from "zustand";

interface ReviewQueue {
  ids: number[];
  at: number;
  /** Where the review started (a route), for the end. */
  back: string;
}

export const useReviewQueue = create<ReviewQueue>(() => ({ ids: [], at: 0, back: "library" }));

export const reviewing = () => useReviewQueue.getState().ids.length > 0;

export function startReview(ids: number[], back: string) {
  useReviewQueue.setState({ ids, at: 0, back });
}

export function endReview() {
  useReviewQueue.setState({ ids: [], at: 0 });
}

/** The next track's id, moving on; null at the end (the review is over). */
export function nextInReview(): number | null {
  const s = useReviewQueue.getState();
  if (s.at + 1 >= s.ids.length) {
    endReview();
    return null;
  }
  useReviewQueue.setState({ at: s.at + 1 });
  return s.ids[s.at + 1]!;
}
