import { GUEST } from "@/app/guest";
import { heartLinkTrack } from "@/features/guest/linkHearts";
import { guestHeart } from "@/features/guest/hearts";
import { setFavorite, type LibraryItem } from "@/api";
import { toastError } from "@/app/toast";
import { queryClient } from "@/app/queryClient";
import { usePlayer } from "@/stores/playerStore";
import { trackKey } from "@/features/library/filter";
import { followStat } from "./engine";

const state = () => usePlayer.getState();
const patch = (p: Parameters<ReturnType<typeof state>["patch"]>[0]) => state().patch(p);

// ---- Favorites / library sync ----
const mapTrack = (t: LibraryItem, id: number, fn: (t: LibraryItem) => LibraryItem) => (t.id === id ? fn(t) : t);

/** Apply a change to every copy of a track the player holds (current, list, queue). */
export function updateTrack(id: number, fn: (t: LibraryItem) => LibraryItem) {
  const s = state();
  patch({
    track: s.track ? mapTrack(s.track, id, fn) : null,
    list: s.list.map((t) => mapTrack(t, id, fn)),
    queue: s.queue.map((e) => ({ ...e, track: mapTrack(e.track, id, fn) })),
  });
}

/** The same change in the library's cached list too (VIS-25: in place, never a whole-list download). */
export function updateEverywhere(id: number, fn: (t: LibraryItem) => LibraryItem) {
  updateTrack(id, fn);
  queryClient.setQueryData<{ items: LibraryItem[] }>(["library"], (d) => d && { ...d, items: d.items.map((t) => mapTrack(t, id, fn)) });
}

/** After the library list is fetched: refresh the player's copies and drop queued tracks that are gone; a deleted track
 *  that plays goes on. Matched by track_id, since numeric ids can change; link and phone tracks are left alone. */
export function syncLibrary(items: LibraryItem[]) {
  const byKey = new Map(items.map((t) => [trackKey(t), t]));
  const now = (t: LibraryItem) => (t.share || t.file ? undefined : byKey.get(trackKey(t)));
  const s = state();
  const track = s.track ? (now(s.track) ?? s.track) : null;
  if (s.track && track && track.id !== s.track.id) followStat(s.track.id, track.id);
  patch({
    track,
    list: s.list.map((t) => now(t) ?? t),
    queue: s.queue.flatMap((e) => {
      const t = now(e.track) ?? (e.track.share || e.track.file || e.track.id < 0 ? e.track : null);
      return t ? [{ ...e, track: t }] : [];
    }),
  });
}

/** Optimistic favorite toggle with rollback (`toggleFavorite`). Defaults to the playing track. */
export async function toggleFavorite(track: LibraryItem | null = state().track) {
  if (!track || track.file) return;
  if (GUEST) return void guestHeart(track); // a guest's heart counts on the link, never on the owner's Favorites
  if (track.share) return heartLinkTrack(track); // someone else's link opened in the app: the same, as this device
  const next = !track.favorite;
  // At once in the player and the library list; the server's refusal flips both back.
  updateEverywhere(track.id, (t) => ({ ...t, favorite: next }));
  try {
    await setFavorite(track.id, next);
  } catch {
    updateEverywhere(track.id, (t) => ({ ...t, favorite: !next }));
    toastError("Could not update favorite");
  }
}
