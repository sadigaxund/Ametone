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
  patch: (p: Partial<Omit<LibraryUiState, "patch">>) => void;
}

export const useLibraryUi = create<LibraryUiState>((set) => ({
  search: "",
  filters: [],
  sortField: null,
  sortDir: -1,
  favOnly: false,
  patch: (p) => set(p),
}));
