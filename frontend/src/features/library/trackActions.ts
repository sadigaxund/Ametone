// Row/list mutations. Server state lives in react-query; the player keeps its own copies (synced via
// `syncLibrary` after each fetch), so mutations that remove a track also scrub the player's list.
import { addToPlaylist, removeFromPlaylist, audioUrl, trackTitle, type LibraryItem } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toggleFavorite } from "@/features/player";
import { libraryKey, playlistsKey } from "./data";
import { trackKey } from "./filter";
import { trashNow } from "./trashNow";

/** Optimistic favorite flip in the list cache; the player handles its own copies, rollback and the toast. */
export async function toggleFav(item: LibraryItem) {
  const flip = (fav: boolean) =>
    queryClient.setQueryData<{ items: LibraryItem[] }>(libraryKey, (d) =>
      d && { items: d.items.map((t) => (t.id === item.id ? { ...t, favorite: fav } : t)) });
  flip(!item.favorite);
  await toggleFavorite(item);
  await queryClient.invalidateQueries({ queryKey: libraryKey });
}

/** Confirm, then move the track to the Trash (a phone file into its Music Folder's .trash). Resolves true once done. */
export async function deleteItem(item: Pick<LibraryItem, "id" | "title" | "filename" | "youtube_id">): Promise<boolean> {
  const ok = await confirm({
    title: `Move "${trackTitle(item)}" to the Trash?`,
    description: "You can restore it from the Trash for 30 days.",
    confirmLabel: "Move to Trash",
    destructive: true,
  });
  if (!ok) return false;
  // At once (VIS-25): the row leaves now, the server moves the file behind it; a refusal brings the row back.
  const refused = await trashNow([item as LibraryItem]);
  if (refused.length) {
    toastError("Could not move the track to the Trash");
    return false;
  }
  toastInfo("Moved to the Trash");
  return true;
}

export async function addItemToPlaylist(pid: string, item: LibraryItem) {
  try {
    await addToPlaylist(pid, trackKey(item));
    await queryClient.invalidateQueries({ queryKey: playlistsKey });
  } catch {
    toastError("Could not add to the playlist");
  }
}

export async function removeItemFromPlaylist(pid: string, item: LibraryItem) {
  try {
    await removeFromPlaylist(pid, trackKey(item));
    await queryClient.invalidateQueries({ queryKey: playlistsKey });
  } catch {
    toastError("Could not remove from the playlist");
  }
}

/** Save the file under its library name (same-origin `download` attribute forces a save). */
export function downloadItem(item: LibraryItem) {
  const a = document.createElement("a");
  a.href = audioUrl(item);
  a.download = item.filename || trackTitle(item);
  document.body.appendChild(a);
  a.click();
  a.remove();
}
