// Row/list mutations. Server state lives in react-query; the player keeps its own copies (synced via
// `syncLibrary` after each fetch), so mutations that remove a track also scrub the player's list.
import { addToPlaylist, removeFromPlaylist, audioUrl, trackTitle, type LibraryItem, type PlaylistDetail, type PlaylistSummary } from "@/api";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toggleFavorite } from "@/features/player";
import { libraryKey, playlistKey, playlistsKey } from "./data";
import { trackKey } from "./filter";
import { trashNow } from "./trashNow";

/** Favorite from a row: at once in the list and the player (`toggleFavorite`, which also flips back on a refusal). */
export async function toggleFav(item: LibraryItem) {
  await toggleFavorite(item);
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

type Lib = { items: LibraryItem[] };
type Summaries = { items: PlaylistSummary[] };

/**
 * Add a track to a manual playlist or take it out, at once (VIS-25): the playlist's list and its count change now, the
 * server's answer then sets the list, and a refusal puts both back with an error. Nothing is downloaded again.
 */
async function playlistStep(pid: string, key: string, add: boolean): Promise<boolean> {
  const detailKey = playlistKey(pid);
  const before = queryClient.getQueryData<PlaylistDetail>(detailKey);
  const summaries = queryClient.getQueryData<Summaries>(playlistsKey);
  const had = before ? before.track_ids.includes(key) : undefined;
  if (before) queryClient.setQueryData<PlaylistDetail>(detailKey, { ...before, track_ids: add ? (had ? before.track_ids : [...before.track_ids, key]) : before.track_ids.filter((t) => t !== key) });
  if (had !== add) queryClient.setQueryData<Summaries>(playlistsKey, (d) => d && { ...d, items: d.items.map((p) => (p.id === pid ? { ...p, count: Math.max(0, p.count + (add ? 1 : -1)) } : p)) });
  try {
    const r = await (add ? addToPlaylist(pid, key) : removeFromPlaylist(pid, key));
    if (r?.track_ids) {
      const prev = queryClient.getQueryData<PlaylistDetail>(detailKey);
      if (prev) queryClient.setQueryData<PlaylistDetail>(detailKey, { ...prev, track_ids: r.track_ids, updated_at: r.updated_at ?? prev.updated_at });
      // The count the sidebar shows: entries whose track is in the library (the server counts the same way).
      const lib = queryClient.getQueryData<Lib>(libraryKey);
      if (lib) {
        const have = new Set(lib.items.map(trackKey));
        const count = r.track_ids.filter((t) => have.has(t)).length;
        queryClient.setQueryData<Summaries>(playlistsKey, (d) => d && { ...d, items: d.items.map((p) => (p.id === pid ? { ...p, count, updated_at: r.updated_at ?? p.updated_at } : p)) });
      }
    }
    return true;
  } catch {
    if (before) queryClient.setQueryData(detailKey, before);
    if (summaries) queryClient.setQueryData(playlistsKey, summaries);
    return false;
  }
}

/** A playlist just made: into the sidebar's cached list and its own (empty), from the server's answer (VIS-25). */
export function rememberNewPlaylist(p: PlaylistSummary) {
  queryClient.setQueryData<Summaries>(playlistsKey, (d) => d && (d.items.some((x) => x.id === p.id) ? d : { ...d, items: [...d.items, { ...p, count: 0 }] }));
  queryClient.setQueryData<PlaylistDetail>(playlistKey(p.id), { ...p, count: 0, track_ids: [] });
}

/** Several tracks by their keys (Add Tracks in a playlist's header): each a step in place, one error at the end. */
export async function addKeysToPlaylist(pid: string, keys: string[]) {
  let failed = 0;
  for (const k of keys) if (!(await playlistStep(pid, k, true))) failed++;
  if (failed) toastError(`${failed} track${failed === 1 ? "" : "s"} not added to the playlist`);
}

export async function addItemToPlaylist(pid: string, item: LibraryItem) {
  if (!(await playlistStep(pid, trackKey(item), true))) toastError("Could not add to the playlist");
}

export async function removeItemFromPlaylist(pid: string, item: LibraryItem) {
  if (!(await playlistStep(pid, trackKey(item), false))) toastError("Could not remove from the playlist");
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
