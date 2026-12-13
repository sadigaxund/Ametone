import { create } from "zustand";
import type { LibraryItemDetail } from "@/api";

/** Import's edit mode (docs/plan.md 15.2): which library track Import is showing instead of a new source. */
export interface EditTrackState {
  editing: null | {
    detail: LibraryItemDetail;
    /** The archived original is there: effects and the cut can change. Else only the details. */
    hasOriginal: boolean;
    /** What the card and the cut were when it opened (Save Changes rebuilds only when they differ). */
    baseFx: string;
    baseCut: [number, number];
    /** The details as they were (compared before they could be lost: a reload, another track). */
    baseMeta: string;
    /** Where Edit was pressed: Cancel and Save Changes go back there. */
    back: string;
    /** Opened from the library row; the original and full details are still on their way (Save waits). */
    loading?: boolean;
    /** A file on this phone (the phone's own library, or its Music Folder beside a server): no original, no effects;
     *  the details go into the file. */
    phone?: boolean;
  };
  saving: boolean;
}

export const useEditTrack = create<EditTrackState>(() => ({ editing: null, saving: false }));
