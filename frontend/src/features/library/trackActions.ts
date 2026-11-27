// Row/list mutations. Server state lives in react-query; the player keeps its own copies (synced via
// `syncLibrary` after each fetch), so mutations that remove a track also scrub the player's list.
import { addToPlaylist, deleteTrack, removeFromPlaylist, audioUrl, trackTitle, type LibraryItem } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError } from "@/app/toast";
import { toggleFavorite, usePlayer } from "@/features/player";
import { libraryKey, playlistsKey } from "./data";
import { trackKey } from "./filter";

const refresh = () => Promise.all([
  queryClient.invalidateQueries({ queryKey: libraryKey }),
  queryClient.invalidateQueries({ queryKey: playlistsKey }),
]);

/** Optimistic favorite flip in the list cache; the player handles its own copies, rollback and the toast. */
export async function toggleFav(item: LibraryItem) {
  const flip = (fav: boolean) =>
    queryClient.setQueryData<{ items: LibraryItem[] }>(libraryKey, (d) =>
      d && { items: d.items.map((t) => (t.id === item.id ? { ...t, favorite: fav } : t)) });
  flip(!item.favorite);
  await toggleFavorite(item);
  await queryClient.invalidateQueries({ queryKey: libraryKey });
}

/** Confirm, then delete the track (MP3 + sidecar; the archived original is kept). Resolves true once deleted. */
export async function deleteItem(item: Pick<LibraryItem, "id" | "title" | "filename" | "youtube_id">): Promise<boolean> {
  const ok = await confirm({
    title: `Delete "${trackTitle(item)}"?`,
    description: "The MP3 and its sidecar are removed (the archived original is kept).",
    confirmLabel: "Delete",
    destructive: true,
  });
  if (!ok) return false;
  try {
    await deleteTrack(item.id);
    // Not playable any more: drop it from the player's list context too (the queue is scrubbed by syncLibrary).
    const { list, patch } = usePlayer.getState();
    patch({ list: list.filter((t) => t.id !== item.id) });
    await refresh();
    return true;
  } catch (e) {
    toastError(e instanceof Error ? e.message : "Delete failed");
    return false;
  }
}

export async function addItemToPlaylist(pid: string, item: LibraryItem) {
  try {
    await addToPlaylist(pid, trackKey(item));
    await queryClient.invalidateQueries({ queryKey: playlistsKey });
  } catch {
    toastError("Add failed");
  }
}

export async function removeItemFromPlaylist(pid: string, item: LibraryItem) {
  try {
    await removeFromPlaylist(pid, trackKey(item));
    await queryClient.invalidateQueries({ queryKey: playlistsKey });
  } catch {
    toastError("Remove failed");
  }
}

/** Save the file under its library name (same-origin `download` attribute forces a save). */
export function downloadItem(item: LibraryItem) {
  const a = document.createElement("a");
  a.href = audioUrl(item.id, item.updated_at);
  a.download = item.filename || trackTitle(item);
  document.body.appendChild(a);
  a.click();
  a.remove();
}
