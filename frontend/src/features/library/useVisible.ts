import { useMemo } from "react";
import type { LibraryItem, PlaylistDetail } from "@/api";
import { useLibraryUi } from "@/stores/libraryUi";
import { usePlaylistDetail } from "./data";
import { applyFilters, applySort, DEFAULT_SORT, passesChips, PLAYLIST_ORDER, trackKey } from "./filter";
import type { ListSource } from "./route";

export interface Visible {
  /** Filtered + sorted tracks: the list on screen and the player's prev/next scope. */
  visible: LibraryItem[];
  /** Tracks of the source before search/filters (the "is it really empty" check). */
  sourceCount: number;
  playlist: PlaylistDetail | undefined;
  playlistStatus: "pending" | "error" | "success" | "idle";
  /** Effective sort field after defaults and the manual-order pseudo field. */
  sortField: string;
  /** Manual playlist shown in its stored order: rows can be dragged. */
  manualOrder: boolean;
  /** Search, filter chips or the favorites toggle narrow the source. */
  narrowed: boolean;
  /** Search, chips or the favorites toggle hide tracks of the open source (the Favorites view itself does not count). */
  hiding: boolean;
  /** Tracks of the open source before search, chips and the favorites toggle ("3 of <baseCount>"). */
  baseCount: number;
  favOnly: boolean;
}

/** Legacy `sourceItems()` -> `applyFilters` -> `applySort`. Dynamic playlists are evaluated client-side. */
export function useVisible(source: ListSource, items: LibraryItem[]): Visible {
  const ui = useLibraryUi();
  const pid = source.type === "playlist" ? source.id : null;
  const detail = usePlaylistDetail(pid);
  const playlist = detail.data;
  const manual = playlist?.kind === "manual";
  const favOnly = source.type === "favorites" || ui.favOnly;
  const requested = ui.sortField ?? (manual ? PLAYLIST_ORDER : DEFAULT_SORT);
  const sortField = requested === PLAYLIST_ORDER && !manual ? DEFAULT_SORT : requested;

  const sourceItems = useMemo(() => {
    if (source.type !== "playlist") return items;
    if (!playlist) return [];
    if (playlist.kind === "dynamic") return items.filter((it) => passesChips(it, playlist.filters));
    const byKey = new Map(items.map((it) => [trackKey(it), it]));
    return playlist.track_ids.flatMap((id) => {
      const it = byKey.get(id);
      return it ? [it] : [];
    });
  }, [source.type, items, playlist]);

  const visible = useMemo(() => {
    const filtered = applyFilters(sourceItems, { search: ui.search, favOnly, filters: ui.filters });
    return sortField === PLAYLIST_ORDER ? filtered : applySort(filtered, sortField, ui.sortDir);
  }, [sourceItems, ui.search, ui.filters, ui.sortDir, favOnly, sortField]);

  return {
    visible,
    sourceCount: sourceItems.length,
    playlist,
    playlistStatus: pid === null ? "idle" : detail.status,
    sortField,
    manualOrder: manual === true && sortField === PLAYLIST_ORDER,
    narrowed: ui.search !== "" || ui.filters.length > 0 || favOnly,
    hiding: ui.search !== "" || ui.filters.length > 0 || (ui.favOnly && source.type !== "favorites"),
    baseCount: source.type === "favorites" ? sourceItems.filter((it) => it.favorite).length : sourceItems.length,
    favOnly,
  };
}
