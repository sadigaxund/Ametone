// The phone library's Trash (owner, 2026-12-08): a deleted Music Folder track's file moves into the folder's hidden
// ".trash" (native trashFile) and waits here 30 days, its playlist places kept; Restore moves it back. Answers the same
// calls as the server's Trash (trash.py), so the Trash screen works on both and lists them together beside a server.
import type { PhoneDoc, PhoneTrack } from "./db";
import { saveSoon } from "./db";
import { phonePlugin } from "./native";

export const TRASH_DAYS = 30;
const DAY = 86400;

export interface PhoneTrashed {
  track: PhoneTrack;
  /** The file in .trash; `track.uri` and `track.rel` are where it was. */
  uri: string;
  /** Unix seconds. */
  at: number;
  /** Playlist id -> position it had. */
  places: Record<string, number>;
  links: Record<string, { phone: string; size: number; updated_at: string }>;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const fail = (status: number, detail: string) => json({ detail }, status);
const now = () => Math.floor(Date.now() / 1000);
const daysLeft = (t: PhoneTrashed) => Math.max(0, TRASH_DAYS - Math.floor((now() - t.at) / DAY));

/** Move `t` to the Trash. */
export async function trashTrack(d: PhoneDoc, t: PhoneTrack): Promise<Response> {
  const p = phonePlugin();
  if (t.missing) { // no file to keep in the Trash: the track goes for good (LIB-62)
    for (const pl of d.playlists) pl.track_ids = pl.track_ids.filter((id) => id !== t.track_id);
    if (d.links) for (const [k, l] of Object.entries(d.links)) if (l.phone === t.track_id) delete d.links[k];
    d.tracks = d.tracks.filter((x) => x !== t);
    saveSoon();
    return json({ deleted: true });
  }
  if (!p?.trashFile) return fail(501, "This version of the app cannot move files to the Trash: update it.");
  let uri: string;
  try {
    uri = (await p.trashFile({ folder: t.folder, uri: t.uri })).uri;
  } catch (e) {
    return fail(409, `${e instanceof Error ? e.message : String(e)}. Choose the Music Folder again in Settings › Library and allow it, then try once more.`);
  }
  const places: Record<string, number> = {};
  for (const pl of d.playlists) {
    const i = pl.track_ids.indexOf(t.track_id);
    if (i >= 0) places[String(pl.id)] = i;
    pl.track_ids = pl.track_ids.filter((id) => id !== t.track_id);
  }
  const links: PhoneTrashed["links"] = {};
  if (d.links) for (const [k, l] of Object.entries(d.links)) if (l.phone === t.track_id) { links[k] = l; delete d.links[k]; }
  d.tracks = d.tracks.filter((x) => x !== t);
  (d.trash ??= []).push({ track: t, uri, at: now(), places, links });
  saveSoon();
  return json({ deleted: true, trashed: true });
}

/** Files past their 30 days go for good (the server's purge_old). */
async function purgeOld(d: PhoneDoc) {
  const old = (d.trash ?? []).filter((t) => daysLeft(t) <= 0);
  if (old.length && (await forever(d, old))) saveSoon();
}

async function forever(d: PhoneDoc, items: PhoneTrashed[]): Promise<boolean> {
  const p = phonePlugin();
  if (!p?.deleteFiles || !items.length) return false;
  const r = await p.deleteFiles({ uris: items.map((t) => t.uri) }).catch(() => ({ deleted: false }));
  // A file already gone (removed by hand, say) leaves the list too; one Android kept stays listed.
  if (!r.deleted && items.length === 1) return false;
  d.trash = (d.trash ?? []).filter((t) => !items.includes(t));
  saveSoon();
  return true;
}

/** GET /library/trash and the calls under it. `rest` is the path after "trash". */
export async function trashCall(d: PhoneDoc, method: string, id: string | undefined, action: string | undefined): Promise<Response> {
  if (method === "GET" && !id) {
    await purgeOld(d);
    const items = (d.trash ?? []).slice().sort((a, b) => b.at - a.at).map((t) => ({
      track_id: t.track.track_id, title: t.track.tags.title || t.track.name, artists: t.track.tags.artists, album: t.track.tags.album,
      duration: t.track.duration, at: t.at, days_left: daysLeft(t), youtube_id: "", where: "phone", size: t.track.size,
    }));
    return json({ items, days: TRASH_DAYS });
  }
  if (method === "POST" && id === "empty") {
    const n = (d.trash ?? []).length;
    await forever(d, d.trash ?? []);
    return json({ deleted: n - (d.trash ?? []).length });
  }
  const t = (d.trash ?? []).find((x) => x.track.track_id === id);
  if (!t) return fail(404, "Not in the Trash");
  if (method === "DELETE" && !action) {
    if (!(await forever(d, [t]))) return fail(409, "Android did not delete the file.");
    return json({ deleted: true });
  }
  if (method === "POST" && action === "restore") {
    const p = phonePlugin();
    if (!p?.restoreFile) return fail(501, "This version of the app cannot restore files: update it.");
    let uri: string;
    try {
      uri = (await p.restoreFile({ folder: t.track.folder, uri: t.uri, rel: t.track.rel })).uri;
    } catch (e) {
      return fail(409, e instanceof Error ? e.message : String(e));
    }
    const track = { ...t.track, uri };
    d.tracks.push(track);
    for (const pl of d.playlists) {
      const at = t.places[String(pl.id)];
      if (at !== undefined && !pl.track_ids.includes(track.track_id)) pl.track_ids.splice(Math.min(at, pl.track_ids.length), 0, track.track_id);
    }
    if (Object.keys(t.links).length) d.links = { ...(d.links ?? {}), ...t.links };
    d.trash = (d.trash ?? []).filter((x) => x !== t);
    saveSoon();
    return json({ restored: true });
  }
  return fail(405, "Not here");
}
