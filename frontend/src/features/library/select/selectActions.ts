// What the selection bar does to the picked tracks. One step for all of them, one toast, one confirm.
import { createPlaylist, trackTitle, type LibraryItem } from "@/api";
import { confirm } from "@/app/confirm";
import { toastError, toastInfo } from "@/app/toast";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { enqueue, playNext, toggleFavorite } from "@/features/player";
import { clearSelection, useSelection } from "@/stores/selection";
import { addItemToPlaylist, rememberNewPlaylist, removeItemFromPlaylist } from "../trackActions";
import { trashNow } from "../trashNow";
import { trackKey } from "@/util/trackKey";

/** Library lists, Unresolved and Shared lists hold tracks (the Trash and Up Next have their own, otherActions.ts). */
const picked = () => useSelection.getState().items as LibraryItem[];
const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;

/** In the order they are listed, so they play in that order. */
export const inListOrder = () => {
  const { ctx } = useSelection.getState();
  const items = picked();
  if (!ctx) return items;
  const at = new Map(ctx.list.map((t, i) => [t.id, i]));
  return [...items].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
};

export function selPlayNext() {
  const list = inListOrder();
  for (const t of [...list].reverse()) playNext(t); // each goes to the front: backwards keeps the list's order
  toastInfo(`${n(list.length)} will play next`);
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
  if (ok.length < list.length) toastInfo(`${n(list.length - ok.length)} on this phone left out, upload them first`);
  return ok;
};

export async function selAddToPlaylist(pid: string) {
  const list = serverTracks();
  for (const t of list) await addItemToPlaylist(pid, t);
  if (list.length) toastInfo(`Added ${n(list.length)} to the playlist`);
  clearSelection();
}

export async function selNewPlaylist(name: string) {
  const p = await createPlaylist({ name, kind: "manual" });
  rememberNewPlaylist(p); // the adds then raise its count
  await selAddToPlaylist(p.id);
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
  for (const t of list) if (!!t.favorite === all) await toggleFavorite(t); // each in place (VIS-25)
  toastInfo(all ? `Removed ${n(list.length)} from Favorites` : `Added ${n(list.length)} to Favorites`);
  clearSelection();
}

export function selKeepOffline() {
  const prefs = useOfflinePrefs.getState();
  const have = new Set(prefs.kept.filter((k) => k.kind === "track").map((k) => k.key));
  const add = picked().filter((t) => t.id > 0 && !have.has(trackKey(t))).map((t) => ({ kind: "track" as const, key: trackKey(t), name: trackTitle(t) }));
  if (add.length) prefs.set({ kept: [...prefs.kept, ...add] });
  toastInfo(`Keeping ${n(picked().length)} offline`);
  clearSelection();
}

export async function selTrash() {
  const list = picked();
  const lost = list.filter((t) => t.missing).length; // without a file there is nothing to keep in the Trash (LIB-62)
  if (lost === list.length) {
    const gone = await confirm({
      title: `Remove ${lost === 1 ? `"${trackTitle(list[0]!)}"` : n(lost)} from the library?`,
      description: "Their plays, Favorites and places in playlists go too. This cannot be undone.".replace("Their", lost === 1 ? "Its" : "Their"),
      confirmLabel: "Remove", destructive: true,
    });
    if (!gone) return;
    clearSelection();
    const left = await trashNow(list);
    if (left.length) toastError(`${n(left.length)} not removed`);
    return;
  }
  const ok = await confirm({
    title: list.length === 1 ? `Move "${trackTitle(list[0]!)}" to the Trash?` : `Move ${n(list.length)} to the Trash?`,
    description: `You can restore them from the Trash for 30 days.${lost ? ` ${n(lost)} without a file ${lost === 1 ? "is" : "are"} removed for good.` : ""}`,
    confirmLabel: "Move to Trash",
    destructive: true,
  });
  if (!ok) return;
  // At once (VIS-25): the rows leave now and the selection ends; refused ones come back.
  clearSelection();
  const refused = await trashNow(list);
  const done = list.length - refused.length;
  if (done) toastInfo(`Moved ${n(done)} to the Trash`);
  if (refused.length) toastError(`${n(refused.length)} not moved to the Trash`);
}

export type { LibraryItem };
