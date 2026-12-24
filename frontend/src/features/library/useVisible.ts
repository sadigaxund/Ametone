import { useMemo } from "react";
import { hasPhoneRows, notOnServer } from "./phoneRows";
import type { LibraryItem, PlaylistDetail } from "@/api";
import { useStoredIds } from "@/features/offline/useStoredIds";
import { useStatsList } from "@/features/stats/statsList";
import { useListUi } from "@/stores/libraryUi";
import { useListSort } from "@/stores/listSorts";
import { usePlaylistDetail } from "./data";
import { applyFilters, applySort, DEFAULT_SORT, dynamicTracks, PLAYLIST_ORDER } from "./filter";
import type { ListSource } from "./route";
import { trackKey } from "@/util/trackKey";

export interface Visible {
  /** Filtered + sorted tracks: the list on screen and the player's prev/next scope. */
  visible: LibraryItem[];
  /** Every track of the open list, whatever is searched or filtered (the header's numbers). */
  all: LibraryItem[];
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
  /** The open source is On This Device. */
  offlineSource: boolean;
  /** The list holds Music Folder files beside a server (On This Phone): "Not on the server" applies. */
  phoneList: boolean;
  /** Only tracks whose file is not found are shown. */
  missingOnly: boolean;
}

/** The list's tracks, filtered and sorted. Dynamic playlists are evaluated in the page. */
export function useVisible(source: ListSource, items: LibraryItem[], opts?: { ordered?: boolean }): Visible {
  const ui = useListUi();
  const sort = useListSort();
  const stored = useStoredIds();
  const statsList = useStatsList((s) => s.list);
  const offlineOnly = source.type === "offline" || ui.offlineOnly;
  // "Not on Server" only means something in On This Phone beside a server; elsewhere it rests until that list.
  const phoneList = hasPhoneRows(items);
  const phoneFilter = ui.notOnServer && phoneList;
  // Rests once nothing is missing any more: its switch is gone then.
  const missingOnly = useMemo(() => ui.missingOnly && items.some((it) => it.missing), [ui.missingOnly, items]);
  const pid = source.type === "playlist" ? source.id : null;
  const folderId = source.type === "folder" ? source.id : null;
  const detail = usePlaylistDetail(pid);
  const playlist = detail.data;
  const manual = playlist?.kind === "manual";
  // A dynamic playlist with a saved sort has an order of its own, shown as "Playlist Order" like a manual one.
  // `ordered`: the items come in an order of their own (a Shared list), shown as the list's order like a playlist's.
  const ordered = !!opts?.ordered || manual || (playlist?.kind === "dynamic" && !!playlist.sort?.field);
  const favOnly = source.type === "favorites" || ui.favOnly;
  const requested = sort.field ?? (ordered ? PLAYLIST_ORDER : DEFAULT_SORT);
  const sortField = requested === PLAYLIST_ORDER && !ordered ? DEFAULT_SORT : requested;

  const sourceItems = useMemo(() => {
    if (source.type === "offline") return items.filter((it) => stored.has(it.id));
    if (folderId) return items.filter((it) => it.folder === folderId);
    if (source.type === "stats") {
      const byId = new Map(items.map((it) => [it.id, it]));
      return (statsList?.ids ?? []).flatMap((id) => byId.get(id) ?? []);
    }
    if (source.type !== "playlist") return items;
    if (!playlist) return [];
    if (playlist.kind === "dynamic") return dynamicTracks(items, playlist.filters, playlist.sort);
    const byKey = new Map(items.map((it) => [trackKey(it), it]));
    return playlist.track_ids.flatMap((id) => {
      const it = byKey.get(id);
      return it ? [it] : [];
    });
  }, [source.type, folderId, items, playlist, stored, statsList]);

  const visible = useMemo(() => {
    const filtered = applyFilters(sourceItems, { search: ui.search, favOnly, filters: ui.filters }).filter(
      (it) => !offlineOnly || stored.has(it.id),
    ).filter((it) => (!phoneFilter || notOnServer(it)) && (!missingOnly || it.missing));
    return sortField === PLAYLIST_ORDER ? filtered : applySort(filtered, sortField, sort.dir);
  }, [sourceItems, ui.search, ui.filters, sort.dir, favOnly, sortField, offlineOnly, stored, phoneFilter, missingOnly]);

  const all = useMemo(() => (source.type === "favorites" ? sourceItems.filter((it) => it.favorite) : sourceItems), [source.type, sourceItems]);

  return {
    visible,
    all,
    sourceCount: sourceItems.length,
    playlist,
    playlistStatus: pid === null ? "idle" : detail.status,
    sortField,
    manualOrder: manual === true && sortField === PLAYLIST_ORDER,
    narrowed: ui.search !== "" || ui.filters.length > 0 || favOnly || offlineOnly || phoneFilter || missingOnly,
    hiding:
      ui.search !== "" || ui.filters.length > 0 || (ui.favOnly && source.type !== "favorites") || (ui.offlineOnly && source.type !== "offline") || phoneFilter || missingOnly,
    baseCount: all.length,
    favOnly,
    offlineSource: source.type === "offline",
    phoneList,
    missingOnly,
  };
}
