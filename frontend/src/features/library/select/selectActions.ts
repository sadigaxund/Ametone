// What the selection bar does to the picked tracks (mock S1). One step for all of them, one toast, one confirm.
import { ApiError, createPlaylist, patchTrack, resolveTracks, trackTitle, type LibraryItem } from "@/api";
import { navigate } from "@/app/router";
import { startReview } from "@/stores/reviewQueue";
import { paths } from "../route";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { useOfflinePrefs } from "@/features/offline/prefs";
import { enqueue, playNext, toggleFavorite } from "@/features/player";
import { clearSelection, useSelection } from "@/stores/selection";
import { libraryKey } from "../data";
import { trackKey } from "../filter";
import { addItemToPlaylist, rememberNewPlaylist, removeItemFromPlaylist } from "../trackActions";
import { trashNow } from "../trashNow";
import { changeRows, mergeRow } from "../rows";

/** Library lists, Unresolved and Shared lists hold tracks (the Trash and Up Next have their own, otherActions.ts). */
const picked = () => useSelection.getState().items as LibraryItem[];
const n = (k: number) => `${k} track${k === 1 ? "" : "s"}`;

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

// Unresolved (mock I4: the same bar, its own actions).

const base = (t: LibraryItem) => (t.filename || "").split("/").pop()!.replace(/\.[^.]+$/, "").trim();

/** These tracks leave Unresolved as they are, at once (VIS-25): their rows change now and those the server does not
 *  take go back. No tag is filled in (a missing one shows as No Title / No Artist). A server from before
 *  POST /library/resolve gets the old way, the file name as a missing title. Resolves with how many it took. */
export async function addAsTheyAre(list: LibraryItem[]): Promise<number> {
  const undo = changeRows(list.map((t) => t.id), (t) => ({ ...t, unresolved: false }));
  void queryClient.invalidateQueries({ queryKey: ["phone-folders"] }); // the phone's tracks beside a server: their own small list
  try {
    const r = await resolveTracks(list.map((t) => t.id));
    if (r.ids) {
      const took = new Set(r.ids);
      for (const t of list) if (!took.has(t.id)) undo(t.id);
      return r.ids.length;
    }
    // full-refetch: an older server says only how many it took, not which.
    if (r.resolved < list.length) await queryClient.invalidateQueries({ queryKey: libraryKey });
    return r.resolved;
  } catch (e) {
    if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 405)) {
      for (const t of list) undo(t.id);
      throw e;
    }
  }
  let done = 0;
  for (const t of list) {
    try {
      mergeRow(await patchTrack(t.id, { title: t.title?.trim() || base(t) || "Untitled" }));
      done++;
    } catch (err) {
      undo(t.id);
      console.warn("Add as they are failed", err);
    }
  }
  return done;
}

/** Each picked track keeps the details it has and leaves Unresolved; the selection ends at once. */
export async function selAddAsTheyAre() {
  const list = inListOrder();
  clearSelection();
  let done: number;
  try {
    done = await addAsTheyAre(list);
  } catch (e) {
    toastFail("Could not add those tracks", "Add as they are failed", e);
    return;
  }
  if (done) toastInfo(`Added ${n(done)} as they are`);
  if (done < list.length) toastError(`${n(list.length - done)} not added`);
}

/** "Artist - Title.mp3" gives both; any other name becomes the title. Tags a track already has are kept. The rows
 *  change at once (VIS-25); the server's answer then sets each row, and a refused one goes back. */
export async function selFillFromNames() {
  const list = inListOrder();
  clearSelection();
  const plan = list.map((t) => {
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base(t));
    const artists = t.artists.length ? t.artists : m ? [m[1]!.trim()] : [];
    // A file brought in without tags has its file name as the title: that counts as none.
    const own = t.title?.trim() && t.title.trim() !== base(t) ? t.title.trim() : "";
    const title = own || (m ? m[2]!.trim() : base(t)) || "Untitled";
    return { t, title, artists };
  });
  const by = new Map(plan.map((p) => [p.t.id, p] as const));
  const undo = changeRows(by.keys(), (t) => ({ ...t, title: by.get(t.id)!.title, artists: by.get(t.id)!.artists, unresolved: false }));
  let done = 0;
  for (const { t, title, artists } of plan) {
    try {
      mergeRow(await patchTrack(t.id, { title, artists }));
      done++;
    } catch (e) {
      undo(t.id);
      console.warn("Fill from file names failed", e);
    }
  }
  if (done) toastInfo(`Filled in ${n(done)} from their file names`);
  if (done < list.length) toastError(`${n(list.length - done)} not filled in`);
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
