import { flushSync } from "react-dom";
import { deletePlaylist, reorderPlaylists, type PlaylistSummary } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError } from "@/app/toast";
import { playlistsKey } from "./data";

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
    await queryClient.invalidateQueries({ queryKey: playlistsKey });
    return true;
  } catch {
    toastError("Could not delete the playlist");
    return false;
  }
}

/** Optimistic reorder (legacy `reorderPlaylists`): splice locally, then POST the id order. */
export async function moveEntry(playlists: PlaylistSummary[], from: number, to: number) {
  const next = [...playlists];
  const [moved] = next.splice(from, 1);
  if (!moved) return;
  next.splice(to, 0, moved);
  flushSync(() => queryClient.setQueryData(playlistsKey, { items: next })); // same task as the drop: no flash of the old order
  try {
    await reorderPlaylists(next.map((p) => p.id));
  } catch {
    /* legacy ignored errors; the refetch below restores the server order */
  }
  await queryClient.invalidateQueries({ queryKey: playlistsKey });
}
