import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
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
  /** Filter popover's "Only on this device" (a chip while on). */
  offlineOnly: boolean;
  /** Only tracks whose file is not found. */
  missingOnly: boolean;
  /** Filter popover's "Only not on the server": On This Phone beside a server (inert in other lists). */
  notOnServer: boolean;
  /** Active Browse-by tab (album, artist, genre, year or a pinned custom key). */
  browseField: string;
  /** Browse's cover row opened into the full grid ("Show All"). */
  browseOpen: boolean;
  /** Cache-buster of facet covers; bumped after an edit (legacy `facetCoverVer`). */
  facetVer: number;
  /** A list header asked to edit this playlist (the sidebar owns the form). */
  editPlaylistId: string | null;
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
  offlineOnly: false,
  missingOnly: false,
  notOnServer: false,
  browseField: "album",
  browseOpen: false,
  facetVer: 0,
  returnPath: "library",
  batchOpen: false,
  editPlaylistId: null,
  patch: (p) => set(p),
}));

/** The toolbar's state for a list on screen. Not the whole store: opening a page sets `returnPath`, and every row of
 *  the list was drawn again for it (2026-12-12, the list picker's stutter). */
export const useListUi = () =>
  useLibraryUi(useShallow((s) => ({
    search: s.search, filters: s.filters, sortField: s.sortField, sortDir: s.sortDir, favOnly: s.favOnly, offlineOnly: s.offlineOnly, missingOnly: s.missingOnly,
    notOnServer: s.notOnServer, browseField: s.browseField, browseOpen: s.browseOpen, facetVer: s.facetVer, patch: s.patch,
  })));
