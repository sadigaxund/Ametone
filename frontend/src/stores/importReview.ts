import { create } from "zustand";

/** One file in the import review (docs/plan.md 15.4c). */
export interface ReviewItem {
  key: string;
  /** "Album/CD1/01 Song.flac": its folder shows as a group. */
  path: string;
  size: number;
  /** Known where the page can tell: tagged (ready), untagged (goes to Unresolved), or the same file is in the library. */
  state?: "ready" | "needs" | "already";
  already?: string;
}

type Act = (keys: string[]) => Promise<void>;
export const useImportReview = create<{ items: ReviewItem[] | null; onImport: Act | null; onReviewEach: Act | null }>(() => ({ items: null, onImport: null, onReviewEach: null }));

/**
 * Show the review; `onImport` gets the ticked files' keys (Add as They Are). With `onReviewEach` the dialog also
 * offers Review One by One for them (owner, 2026-12-08 item 8: several at once always ask which).
 */
export function openReview(items: ReviewItem[], onImport: Act, onReviewEach?: Act) {
  useImportReview.setState({ items, onImport, onReviewEach: onReviewEach ?? null });
}
