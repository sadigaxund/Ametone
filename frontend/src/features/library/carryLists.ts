// After phone tracks are uploaded (docs/plan.md 15.7): they keep their place in the phone's playlists and Favorites on
// the server too. Everything happens for the account signed in on this phone (the server keeps playlists and
// Favorites per account), only ever adds (no track leaves a playlist, nothing is reordered, no Favorite is taken
// away), and matches playlists by name, so a second upload fills in the same playlist instead of making another.
import { addToPlaylist, createPlaylist, getPlaylist, listLibrary, listPlaylists, setFavorite } from "@/api";
import { phoneDoc } from "@/api/local/db";
import { uploadedAs } from "@/api/local/links";

const norm = (s: string) => s.trim().toLowerCase();

export interface Carried {
  favorites: number;
  playlists: number;
}

/** `sent`: the phone tracks just uploaded (their phone track ids). */
export async function carryLists(sent: string[]): Promise<Carried> {
  const done: Carried = { favorites: 0, playlists: 0 };
  if (!sent.length) return done;
  const d = await phoneDoc();
  const just = new Set(sent);
  // Every phone track that is on the server by now, new or uploaded before: phone track id -> server track id.
  const server = new Map<string, string>();
  for (const t of d.tracks) {
    const s = uploadedAs(d, t.track_id);
    if (s) server.set(t.track_id, s);
  }
  const { items } = await listLibrary();
  const byTrackId = new Map(items.filter((i) => i.id > 0).map((i) => [i.track_id, i]));

  // Favorites: the tracks just sent that are Favorites on the phone.
  for (const t of d.tracks) {
    if (!just.has(t.track_id) || !t.favorite) continue;
    const it = byTrackId.get(server.get(t.track_id) ?? "");
    if (it && !it.favorite) {
      await setFavorite(it.id, true);
      done.favorites++;
    }
  }

  // Playlists holding a track just sent: the playlist of the same name on the server (made when missing) gets every
  // uploaded track of it it lacks, in the phone's order, after its own tracks. Smart playlists fill themselves.
  const touched = d.playlists.filter((p) => p.kind !== "dynamic" && p.track_ids.some((id) => just.has(id)));
  if (!touched.length) return done;
  const mine = (await listPlaylists()).items.filter((p) => p.kind !== "dynamic");
  for (const p of touched) {
    let target = mine.find((x) => norm(x.name) === norm(p.name));
    if (!target) {
      target = await createPlaylist({ name: p.name, kind: "manual" });
      mine.push(target);
    }
    const has = new Set((await getPlaylist(target.id)).track_ids);
    let added = 0;
    for (const id of p.track_ids) {
      const s = server.get(id);
      if (!s || has.has(s)) continue;
      await addToPlaylist(target.id, s);
      has.add(s);
      added++;
    }
    if (added) done.playlists++;
  }
  return done;
}
