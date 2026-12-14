// Moving tracks to the Trash answers at once (owner 2026-12-11, VIS-25): the rows leave the list and the player's list
// before the server is asked; the server moves the files behind them. A refusal puts its row back where it was.
import { deleteForever, deleteTrack, restoreTrack, type LibraryItem, type PlaylistSummary, type TrashItem, type TrashList } from "@/api";
import { queryClient } from "@/app/queryClient";
import { usePlayer } from "@/features/player";
import { libraryKey, playlistsKey } from "./data";

type Lib = { items: LibraryItem[] };

/** Take the tracks out of the cached list and the player's list now; returns how to put one back. */
function takeOut(ids: Set<number>) {
  const before = queryClient.getQueryData<Lib>(libraryKey)?.items ?? [];
  const at = new Map(before.map((t, i) => [t.id, i] as const));
  queryClient.setQueryData<Lib>(libraryKey, (d) => d && { ...d, items: d.items.filter((t) => !ids.has(t.id)) });
  const { list, patch } = usePlayer.getState();
  patch({ list: list.filter((t) => !ids.has(t.id)) });
  return (t: LibraryItem) =>
    queryClient.setQueryData<Lib>(libraryKey, (d) => {
      if (!d || d.items.some((x) => x.id === t.id)) return d;
      const items = [...d.items];
      items.splice(Math.min(at.get(t.id) ?? items.length, items.length), 0, t);
      return { ...d, items };
    });
}

/** Move the counts of the playlists the server took the track out of (-1) or put it back into (+1). */
function moveCounts(pids: string[] | undefined, by: number) {
  if (!pids?.length) return;
  const these = new Set(pids);
  queryClient.setQueryData<{ items: PlaylistSummary[] }>(playlistsKey, (d) =>
    d && { ...d, items: d.items.map((p) => (these.has(p.id) ? { ...p, count: Math.max(0, p.count + by) } : p)) });
}
const lowerCounts = (pids: string[] | undefined) => moveCounts(pids, -1);

/** Take entries out of the cached Trash list now; returns how to put one back where it was. */
function outOfTrash(ids: Set<string>) {
  const before = queryClient.getQueryData<TrashList>(["trash"])?.items ?? [];
  const at = new Map(before.map((t, i) => [t.track_id, i] as const));
  queryClient.setQueryData<TrashList>(["trash"], (d) => d && { ...d, items: d.items.filter((t) => !ids.has(t.track_id)) });
  return (t: TrashItem) =>
    queryClient.setQueryData<TrashList>(["trash"], (d) => {
      if (!d || d.items.some((x) => x.track_id === t.track_id)) return d;
      const items = [...d.items];
      items.splice(Math.min(at.get(t.track_id) ?? items.length, items.length), 0, t);
      return { ...d, items };
    });
}

/**
 * Restore these Trash entries: they leave the Trash at once and go back into the library list from the server's
 * answer (its row, the playlists it went back into). Resolves with the ones the server refused (back in the Trash).
 */
export async function restoreNow(entries: TrashItem[]): Promise<TrashItem[]> {
  const putBack = outOfTrash(new Set(entries.map((t) => t.track_id)));
  const refused: TrashItem[] = [];
  let unknown = false;
  for (const t of entries) {
    try {
      const r = await restoreTrack(t.track_id);
      if (r?.item) {
        const row = r.item;
        queryClient.setQueryData<Lib>(libraryKey, (d) => d && (d.items.some((x) => x.id === row.id) ? d : { ...d, items: [row, ...d.items] }));
        moveCounts(r.playlists, 1);
      } else unknown = true;
    } catch (e) {
      console.warn("Restore failed", e);
      putBack(t);
      refused.push(t);
    }
  }
  // full-refetch: an older server, or the phone's own Trash, answers without the track's row.
  if (unknown) await Promise.all([queryClient.invalidateQueries({ queryKey: libraryKey }), queryClient.invalidateQueries({ queryKey: playlistsKey })]);
  void queryClient.invalidateQueries({ queryKey: ["phone-folders"] });
  return refused;
}

/** Delete these Trash entries for good: gone from the Trash at once; the library list is not touched. */
export async function forgetNow(entries: TrashItem[]): Promise<TrashItem[]> {
  const putBack = outOfTrash(new Set(entries.map((t) => t.track_id)));
  const refused: TrashItem[] = [];
  for (const t of entries) {
    try {
      await deleteForever(t.track_id);
    } catch (e) {
      console.warn("Delete for good failed", e);
      putBack(t);
      refused.push(t);
    }
  }
  return refused;
}

/**
 * Move these tracks to the Trash: gone from the screen at once, then one server call each. Resolves with the tracks
 * the server refused (they are back in the list).
 */
export async function trashNow(items: LibraryItem[]): Promise<LibraryItem[]> {
  const putBack = takeOut(new Set(items.map((t) => t.id)));
  const refused: LibraryItem[] = [];
  for (const t of items) {
    try {
      const r = await deleteTrack(t.id);
      lowerCounts(r.trashed?.playlists);
    } catch (e) {
      console.warn("Move to the Trash failed", e);
      putBack(t);
      refused.push(t);
    }
  }
  // The Trash is its own short list: fetching it again is not the whole library.
  void queryClient.invalidateQueries({ queryKey: ["trash"] });
  // The phone's tracks beside a server live in their own small list.
  void queryClient.invalidateQueries({ queryKey: ["phone-folders"] });
  return refused;
}
