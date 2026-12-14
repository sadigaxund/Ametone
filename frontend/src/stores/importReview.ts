import { create } from "zustand";

/** One file in the import review (docs/plan.md 15.4c). */
export interface ReviewItem {
  key: string;
  /** "Album/CD1/01 Song.flac": its folder shows as a group. */
  path: string;
  size: number;
  /** Known where the page can tell: tagged (ready), untagged (needs details, still goes in as it is), or the same file is in the library. */
  state?: "ready" | "needs" | "already";
  already?: string;
}

type Act = (keys: string[]) => Promise<void>;
/** The three choices every import of several files offers (docs/plan.md 30), each given the ticked files' keys. */
export interface ReviewChoices {
  /** Add as They Are: straight into the library. */
  asIs: Act;
  /** Review One by One: now, in the editor. */
  each: Act;
  /** Review Later: into Unresolved. */
  later: Act;
}
export const useImportReview = create<{ items: ReviewItem[] | null; choices: ReviewChoices | null }>(() => ({ items: null, choices: null }));

/** Show the review of several files with the three choices. */
export function openReview(items: ReviewItem[], choices: ReviewChoices) {
  useImportReview.setState({ items, choices });
}
