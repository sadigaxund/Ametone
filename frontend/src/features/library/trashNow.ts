// Moving tracks to the Trash answers at once (owner 2026-12-11, VIS-25): the rows leave the list and the player's list
// before the server is asked; the server moves the files behind them. A refusal puts its row back where it was.
import { deleteTrack, type LibraryItem, type PlaylistSummary } from "@/api";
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

/** Lower the counts of the playlists the server took the track out of. */
function lowerCounts(pids: string[] | undefined) {
  if (!pids?.length) return;
  const less = new Set(pids);
  queryClient.setQueryData<{ items: PlaylistSummary[] }>(playlistsKey, (d) =>
    d && { ...d, items: d.items.map((p) => (less.has(p.id) ? { ...p, count: Math.max(0, p.count - 1) } : p)) });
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
