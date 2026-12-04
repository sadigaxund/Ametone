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

export const useImportReview = create<{ items: ReviewItem[] | null; onImport: ((keys: string[]) => Promise<void>) | null }>(() => ({ items: null, onImport: null }));

/** Show the review; `onImport` gets the ticked files' keys. */
export function openReview(items: ReviewItem[], onImport: (keys: string[]) => Promise<void>) {
  useImportReview.setState({ items, onImport });
}
