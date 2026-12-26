import { flushSync } from "react-dom";
import { deletePlaylist, reorderPlaylists, type PlaylistSummary } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { replaceWith } from "@/app/router";
import { toastError } from "@/app/toast";
import { playlistKey, playlistsKey } from "./data";
import { paths } from "./route";

/** Confirm then delete; resolves true when the playlist is gone. Tracks themselves are kept. */
export async function removePlaylist(p: PlaylistSummary): Promise<boolean> {
  const ok = await confirm({
    title: `Delete playlist "${p.name}"?`,
    description: "The tracks themselves are kept.",
    confirmLabel: "Delete",
    destructive: true,
  });
  if (!ok) return false;
  try {
    await deletePlaylist(p.id);
    // Out of the sidebar's list in place (VIS-25).
    queryClient.setQueryData<{ items: PlaylistSummary[] }>(playlistsKey, (d) => d && { ...d, items: d.items.filter((x) => x.id !== p.id) });
    queryClient.removeQueries({ queryKey: playlistKey(p.id) });
    return true;
  } catch {
    toastError("Could not delete the playlist");
    return false;
  }
}

/** Delete from any menu; its open page goes back to Browse. */
export async function deletePlaylistHere(p: PlaylistSummary) {
  if ((await removePlaylist(p)) && window.location.hash === `#/${paths.playlist(p.id)}`) replaceWith(paths.all);
}

/** Optimistic reorder: splice locally, then POST the id order. */
export async function moveEntry(playlists: PlaylistSummary[], from: number, to: number) {
  const next = [...playlists];
  const [moved] = next.splice(from, 1);
  if (!moved) return;
  next.splice(to, 0, moved);
  flushSync(() => queryClient.setQueryData(playlistsKey, { items: next })); // same task as the drop: no flash of the old order
  try {
    await reorderPlaylists(next.map((p) => p.id));
  } catch {
    // Refused: the order before the drag comes back (VIS-25), with an error.
    queryClient.setQueryData(playlistsKey, { items: playlists });
    toastError("Could not change the order");
  }
}
