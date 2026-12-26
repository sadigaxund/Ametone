// Which details window is open: the editor's, one library song's, or the list of several.
import { create } from "zustand";
import type { LibraryItem } from "@/api";

export type DetailsTab = "search" | "history";
type Open = { kind: "editor"; tab: DetailsTab } | { kind: "track"; item: LibraryItem; tab: DetailsTab } | { kind: "many" };

export const useDetailsWindow = create<{ open: Open | null }>(() => ({ open: null }));
export const openEditorDetails = (tab: DetailsTab) => useDetailsWindow.setState({ open: { kind: "editor", tab } });
export const openTrackDetails = (item: LibraryItem) => useDetailsWindow.setState({ open: { kind: "track", item, tab: "search" } });
export const openManyDetails = () => useDetailsWindow.setState({ open: { kind: "many" } });
export const closeDetails = () => useDetailsWindow.setState({ open: null });
