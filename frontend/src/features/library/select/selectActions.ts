// What the selection bar does to the picked tracks (mock S1). One step for all of them, one toast, one confirm.
import { createPlaylist, deleteTrack, trackTitle, type LibraryItem } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { enqueue, playNext, toggleFavorite, usePlayer } from "@/features/player";
import { clearSelection, useSelection } from "@/stores/selection";
import { libraryKey, playlistsKey } from "../data";
import { trackKey } from "../filter";
import { addItemToPlaylist, removeItemFromPlaylist } from "../trackActions";

const picked = () => useSelection.getState().items;
const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;
const refresh = () => Promise.all([
  queryClient.invalidateQueries({ queryKey: libraryKey }),
  queryClient.invalidateQueries({ queryKey: playlistsKey }),
  queryClient.invalidateQueries({ queryKey: ["phone-folders"] }),
]);

/** In the order they are listed, so they play in that order. */
const inListOrder = () => {
  const { items, ctx } = useSelection.getState();
  if (!ctx) return items;
  const at = new Map(ctx.list.map((t, i) => [t.id, i]));
  return [...items].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
};

export function selPlayNext() {
  const list = inListOrder();
  for (const t of [...list].reverse()) playNext(t); // each goes to the front: backwards keeps the list's order
  toastInfo(`${n(list.length)} play next`);
  clearSelection();
}

export function selEnqueue() {
  const list = inListOrder();
  for (const t of list) enqueue(t);
  toastInfo(`Added ${n(list.length)} to the queue`);
  clearSelection();
}

/** Playlists need the server's copy: a phone track beside a server (negative id) is left out, and said so. */
const serverTracks = () => {
  const list = inListOrder();
  const ok = list.filter((t) => t.id > 0);
  if (ok.length < list.length) toastInfo(`${n(list.length - ok.length)} on this phone left out`, "Upload them first, from each track's menu.");
  return ok;
};

export async function selAddToPlaylist(pid: string, name: string) {
  const list = serverTracks();
  for (const t of list) await addItemToPlaylist(pid, t);
  if (list.length) toastInfo(`Added ${n(list.length)} to ${name}`);
  clearSelection();
}

export async function selNewPlaylist(name: string) {
  const p = await createPlaylist({ name, kind: "manual" });
  await selAddToPlaylist(p.id, name);
}

export async function selRemoveFromPlaylist(pid: string) {
  const list = picked();
  for (const t of list) await removeItemFromPlaylist(pid, t);
  toastInfo(`Removed ${n(list.length)} from the playlist`);
  clearSelection();
}

/** Favorite every picked track, or, when all already are, unfavorite them. */
export async function selFavorite() {
  const list = picked();
  const all = list.every((t) => t.favorite);
  for (const t of list) if (!!t.favorite === all) await toggleFavorite(t);
  await queryClient.invalidateQueries({ queryKey: libraryKey });
  toastInfo(all ? `Removed ${n(list.length)} from Favorites` : `Added ${n(list.length)} to Favorites`);
  clearSelection();
}

export function selKeepOffline() {
  const prefs = useOfflinePrefs.getState();
  const have = new Set(prefs.kept.filter((k) => k.kind === "track").map((k) => k.key));
  const add = picked().filter((t) => t.id > 0 && !have.has(trackKey(t))).map((t) => ({ kind: "track" as const, key: trackKey(t), name: trackTitle(t) }));
  if (add.length) prefs.set({ kept: [...prefs.kept, ...add] });
  toastInfo(`Keeping ${n(picked().length)} offline`, "Downloads in the background while the app is open.");
  clearSelection();
}

export async function selTrash() {
  const list = picked();
  const ok = await confirm({
    title: list.length === 1 ? `Move "${trackTitle(list[0]!)}" to the Trash?` : `Move ${n(list.length)} to the Trash?`,
    description: "You can restore them from the Trash for 30 days.",
    confirmLabel: "Move to Trash",
    destructive: true,
  });
  if (!ok) return;
  let done = 0;
  for (const t of list) {
    try {
      await deleteTrack(t.id);
      done++;
    } catch (e) {
      toastError(`${trackTitle(t)}: ${e instanceof Error ? e.message : "not moved"}`);
    }
  }
  const gone = new Set(list.map((t) => t.id));
  const { list: playing, patch } = usePlayer.getState();
  patch({ list: playing.filter((t) => !gone.has(t.id)) });
  await refresh();
  void queryClient.invalidateQueries({ queryKey: ["trash"] });
  if (done) toastInfo(`Moved ${n(done)} to the Trash`);
  clearSelection();
}

export type { LibraryItem };
