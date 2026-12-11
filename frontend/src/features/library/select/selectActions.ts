// What the selection bar does to the picked tracks (mock S1). One step for all of them, one toast, one confirm.
import { ApiError, createPlaylist, deleteTrack, patchTrack, resolveTracks, trackTitle, type LibraryItem } from "@/api";
import { navigate } from "@/app/router";
import { startReview } from "@/stores/reviewQueue";
import { paths } from "../route";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { enqueue, playNext, toggleFavorite, usePlayer } from "@/features/player";
import { clearSelection, useSelection } from "@/stores/selection";
import { libraryKey, playlistsKey } from "../data";
import { trackKey } from "../filter";
import { addItemToPlaylist, removeItemFromPlaylist } from "../trackActions";

/** Library lists, Unresolved and Shared lists hold tracks (the Trash and Up Next have their own, otherActions.ts). */
const picked = () => useSelection.getState().items as LibraryItem[];
const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;
const refresh = () => Promise.all([
  queryClient.invalidateQueries({ queryKey: libraryKey }),
  queryClient.invalidateQueries({ queryKey: playlistsKey }),
  queryClient.invalidateQueries({ queryKey: ["phone-folders"] }),
]);

/** In the order they are listed, so they play in that order. */
const inListOrder = () => {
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
  toastInfo(`Keeping ${n(picked().length)} offline`);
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
      console.warn("Move to the Trash failed", e);
    }
  }
  const gone = new Set(list.map((t) => t.id));
  const { list: playing, patch } = usePlayer.getState();
  patch({ list: playing.filter((t) => !gone.has(t.id)) });
  await refresh();
  void queryClient.invalidateQueries({ queryKey: ["trash"] });
  if (done) toastInfo(`Moved ${n(done)} to the Trash`);
  if (done < list.length) toastError(`${n(list.length - done)} not moved to the Trash`);
  clearSelection();
}

// Unresolved (mock I4: the same bar, its own actions).

const base = (t: LibraryItem) => (t.filename || "").split("/").pop()!.replace(/\.[^.]+$/, "").trim();

/** These tracks leave Unresolved as they are: no tag is filled in (a missing one shows as No Title / No Artist). A
 *  server from before POST /library/resolve gets the old way, the file name as a missing title. */
export async function addAsTheyAre(list: LibraryItem[]): Promise<number> {
  try {
    return (await resolveTracks(list.map((t) => t.id))).resolved;
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 405)) throw e;
  }
  let done = 0;
  for (const t of list) {
    try {
      await patchTrack(t.id, { title: t.title?.trim() || base(t) || "Untitled" });
      done++;
    } catch (err) {
      console.warn("Add as they are failed", err);
    }
  }
  return done;
}

/** Each picked track keeps the details it has and leaves Unresolved. */
export async function selAddAsTheyAre() {
  const list = inListOrder();
  let done = 0;
  try {
    done = await addAsTheyAre(list);
  } catch (e) {
    toastFail("Could not add those tracks", "Add as they are failed", e);
  }
  await refresh();
  if (done) toastInfo(`Added ${n(done)} as they are`);
  if (done && done < list.length) toastError(`${n(list.length - done)} not added`);
  clearSelection();
}

/** "Artist - Title.mp3" gives both; any other name becomes the title. Tags a track already has are kept. */
export async function selFillFromNames() {
  const list = inListOrder();
  let done = 0;
  for (const t of list) {
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base(t));
    const artists = t.artists.length ? t.artists : m ? [m[1]!.trim()] : [];
    // A file brought in without tags has its file name as the title: that counts as none.
    const own = t.title?.trim() && t.title.trim() !== base(t) ? t.title.trim() : "";
    const title = own || (m ? m[2]!.trim() : base(t)) || "Untitled";
    try {
      await patchTrack(t.id, { title, artists });
      done++;
    } catch (e) {
      console.warn("Fill from file names failed", e);
    }
  }
  await refresh();
  if (done) toastInfo(`Filled in ${n(done)} from their file names`);
  if (done < list.length) toastError(`${n(list.length - done)} not filled in`);
  clearSelection();
}

/** Open the picked tracks in the editor one after another ("Reviewing 2 of 5"). */
export function selReview() {
  const ids = inListOrder().map((t) => t.id);
  if (!ids.length) return;
  startReview(ids, window.location.hash.replace(/^#\/?/, "") || "library");
  clearSelection();
  navigate(paths.edit(ids[0]!));
}

export type { LibraryItem };
