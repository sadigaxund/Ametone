import { useMemo } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { GUEST } from "@/app/guest";
import { useRoute } from "@/app/router";
import type { PlaylistFilter } from "@/api";

/** What one list is searched and filtered by. */
interface ListUi {
  search: string;
  filters: PlaylistFilter[];
  favOnly: boolean;
  /** Filter popover's "Only on this device" (a chip while on). */
  offlineOnly: boolean;
  /** Only tracks whose file is not found. */
  missingOnly: boolean;
  /** Filter popover's "Only not on the server": On This Phone beside a server (inert in other lists). */
  notOnServer: boolean;
}

/** The library's state, in memory only: it survives moving around, not a reload. */
interface LibraryUiState {
  /** Search and filters of each list, by its address (LIB-68). */
  lists: Record<string, ListUi>;
  /** Active Browse-by tab (album, artist, genre, year or a pinned custom key). */
  browseField: string;
  /** Browse's cover row opened into the full grid ("Show All"). */
  browseOpen: boolean;
  /** Cache-buster of facet covers; bumped after an edit. */
  facetVer: number;
  /** A list header asked to edit this playlist (the sidebar owns the form). */
  editPlaylistId: string | null;
  /** A playlist's menu asked to add tracks to it, or to open it with its drag handles. */
  addToPlaylistId: string | null;
  reorderPlaylistId: string | null;
  /** Batch Edit Metadata dialog open (opened from the Filter popover). */
  batchOpen: boolean;
  /** Library route the editor and batch edit return to (the last list, browse or unresolved screen). */
  returnPath: string;
  patch: (p: Partial<Omit<LibraryUiState, "patch">>) => void;
}

const NONE: ListUi = { search: "", filters: [], favOnly: false, offlineOnly: false, missingOnly: false, notOnServer: false };

export const useLibraryUi = create<LibraryUiState>((set) => ({
  lists: {},
  browseField: "album",
  browseOpen: false,
  facetVer: 0,
  returnPath: "library",
  batchOpen: false,
  editPlaylistId: null,
  addToPlaylistId: null,
  reorderPlaylistId: null,
  patch: (p) => set(p),
}));

/** Search and filters of the list on screen (its address names it) and how to change them. Not the whole store: opening a
 *  page sets `returnPath`, which would draw every row again. */
export function useListUi() {
  const { view, rest } = useRoute();
  const key = GUEST ? "guest" : [view, ...rest].join("/");
  const list = useLibraryUi((s) => s.lists[key]) ?? NONE;
  const shared = useLibraryUi(useShallow((s) => ({ browseField: s.browseField, browseOpen: s.browseOpen, facetVer: s.facetVer, patch: s.patch })));
  return useMemo(() => ({
    ...list, ...shared,
    patchList: (p: Partial<ListUi>) => useLibraryUi.setState((s) => ({ lists: { ...s.lists, [key]: { ...(s.lists[key] ?? NONE), ...p } } })),
    clearList: () => useLibraryUi.setState((s) => ({ lists: { ...s.lists, [key]: NONE } })),
  }), [list, shared, key]);
}
