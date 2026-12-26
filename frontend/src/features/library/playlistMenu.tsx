import { ArrowDownToLine, ArrowUpDown, ListMusic, ListPlus, Pencil, Play, Share2, Shuffle, Trash2 } from "lucide-react";
import { DropdownMenuItem } from "my-you-eye";
import { getPlaylist, playlistCoverUrl, type LibraryItem, type PlaylistSummary } from "@/api";
import { useRoute } from "@/app/router";
import { queryClient } from "@/app/queryClient";
import { toastFail } from "@/app/toastFail";
import { toggleKeep, useIsKept, useKeepAvailable } from "@/features/offline/keep";
import { playList, playShuffled } from "@/features/player";
import { useShareAvailable } from "@/features/share/available";
import { openShare } from "@/features/share/ShareDialog";
import { useLibraryUi } from "@/stores/libraryUi";
import { sortedBy } from "@/stores/listSorts";
import { AddTracksDialog } from "./AddTracksDialog";
import { libraryKey, playlistKey, usePlaylistDetail } from "./data";
import { dynamicTracks, PLAYLIST_ORDER } from "./filter";
import { deletePlaylistHere } from "./playlistActions";
import { paths } from "./route";
import { addKeysToPlaylist } from "./trackActions";
import { trackKey } from "@/util/trackKey";
import type { SheetModel } from "./MenuSheet";
import type { MenuAction } from "./trackMenuModel";

/** A playlist's tracks in its own order, from outside its page. */
async function tracksOf(p: PlaylistSummary): Promise<LibraryItem[]> {
  const items = (queryClient.getQueryData<{ items: LibraryItem[] }>(libraryKey)?.items ?? []).filter((it) => !it.unresolved);
  if (p.kind === "dynamic") return dynamicTracks(items, p.filters, p.sort);
  const { track_ids } = await queryClient.fetchQuery({ queryKey: playlistKey(p.id), queryFn: () => getPlaylist(p.id), staleTime: 30_000 });
  const byKey = new Map(items.map((it) => [trackKey(it), it]));
  return track_ids.flatMap((id) => byKey.get(id) ?? []);
}
const start = (p: PlaylistSummary, play: typeof playShuffled) => () =>
  void tracksOf(p).then((t) => { if (t.length) play(t, p.name); }).catch((e) => toastFail("Could not play the playlist", "Playlist failed", e));

/** What a playlist's menu offers: the sheet on phones, the items on computers. */
export function usePlaylistMenu(p: PlaylistSummary, count = p.count) {
  const { go } = useRoute();
  const canKeep = useKeepAvailable();
  const kept = useIsKept("playlist", p.id);
  const canShare = useShareAvailable();
  const patch = useLibraryUi((s) => s.patch);
  const path = paths.playlist(p.id);
  const sort = sortedBy(path);
  const list = useLibraryUi((s) => s.lists[path]);
  const narrowed = !!list && (list.search !== "" || list.filters.length > 0 || list.favOnly || list.offlineOnly || list.missingOnly);
  const manual = p.kind !== "dynamic";
  const keep: MenuAction = { label: kept ? "Don't Keep" : "Keep Offline", short: kept ? "Don't Keep" : "Keep", icon: <ArrowDownToLine aria-hidden />, disabled: !canKeep, onSelect: () => void toggleKeep({ kind: "playlist", key: p.id, name: p.name }) };
  const edit: MenuAction = { label: "Edit", icon: <Pencil aria-hidden />, onSelect: () => patch({ editPlaylistId: p.id }) };
  const danger: MenuAction = { label: "Delete Playlist", icon: <Trash2 aria-hidden />, onSelect: () => void deletePlaylistHere(p) };
  const sheet = (): SheetModel => ({
    title: p.name, sub: `${manual ? "Playlist" : "Dynamic playlist"} · ${count} track${count === 1 ? "" : "s"}`,
    cover: p.has_cover ? playlistCoverUrl(p.id, p.updated_at, 96) : null, icon: <ListMusic aria-hidden />,
    big: [
      { label: "Play", icon: <Play aria-hidden />, disabled: !count, onSelect: start(p, (t, n) => playList(t, 0, n, { shuffle: false })) },
      { label: "Shuffle", icon: <Shuffle aria-hidden />, disabled: !count, onSelect: start(p, playShuffled) },
      keep,
      { label: "Add Tracks", short: "Add", icon: <ListPlus aria-hidden />, disabled: !manual, onSelect: () => patch({ addToPlaylistId: p.id }) },
    ],
    rest: [
      // Only a whole list in its own order can be reordered.
      { label: "Reorder", icon: <ArrowUpDown aria-hidden />, disabled: !manual || count < 2 || narrowed || (sort !== null && sort !== PLAYLIST_ORDER), onSelect: () => { patch({ reorderPlaylistId: p.id }); go(path); } },
      { label: "Share", icon: <Share2 aria-hidden />, disabled: !canShare, onSelect: () => openShare({ kind: "playlist", ref: p.id, title: p.name }) },
      edit,
    ],
    danger,
  });
  const items = (
    <>
      <DropdownMenuItem onSelect={edit.onSelect}>{edit.icon} Edit Playlist</DropdownMenuItem>
      {canKeep && <DropdownMenuItem onSelect={keep.onSelect}>{keep.icon} {keep.label}</DropdownMenuItem>}
      <DropdownMenuItem destructive onSelect={danger.onSelect}>{danger.icon} {danger.label}</DropdownMenuItem>
    </>
  );
  return { sheet, items };
}

/** Add Tracks for whichever playlist's menu asked, mounted once beside the Library. */
export function PlaylistAddTracks() {
  const { addToPlaylistId: id, patch } = useLibraryUi();
  const p = usePlaylistDetail(id).data;
  if (!id || !p) return null;
  return (
    <AddTracksDialog
      title={p.name} has={p.track_ids} already="Already in this playlist" onClose={() => patch({ addToPlaylistId: null })}
      onAdd={(ids) => addKeysToPlaylist(p.id, ids)}
    />
  );
}
