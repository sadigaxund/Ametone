import { create } from "zustand";
import type { PlaylistFilter } from "@/api";

/**
 * Library toolbar state. In memory only, like the legacy UI (it never persisted search, filters,
 * sort or the favorites toggle), so it survives sub-route navigation but not a reload.
 */
interface LibraryUiState {
  search: string;
  filters: PlaylistFilter[];
  /** `null` = the source's own default (Date added; playlist order inside a manual playlist). */
  sortField: string | null;
  /** -1 descending (legacy default), 1 ascending. */
  sortDir: 1 | -1;
  favOnly: boolean;
  /** Active Browse-by tab (album, artist, genre, year or a pinned custom key). */
  browseField: string;
  /** Where an opened facet came from: the capped band on All tracks, or the full grid. */
  browseFrom: "all" | "grid";
  /** Cache-buster of facet covers; bumped after an edit (legacy `facetCoverVer`). */
  facetVer: number;
  /** Batch Edit Metadata dialog open (opened from the Filter popover). */
  batchOpen: boolean;
  /** Library route the editor and batch edit return to (the last list, browse or unresolved screen). */
  returnPath: string;
  patch: (p: Partial<Omit<LibraryUiState, "patch">>) => void;
}

export const useLibraryUi = create<LibraryUiState>((set) => ({
  search: "",
  filters: [],
  sortField: null,
  sortDir: -1,
  favOnly: false,
  browseField: "album",
  browseFrom: "grid",
  facetVer: 0,
  returnPath: "library",
  batchOpen: false,
  patch: (p) => set(p),
}));
