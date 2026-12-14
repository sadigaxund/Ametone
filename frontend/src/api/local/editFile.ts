// The phone editor's Save: the edit, then the file itself.
import { toastFail } from "@/app/toastFail";
import type { LibraryPatch } from "../library";
import { saveSoon, type PhoneTrack } from "./db";
import { holdFile } from "./fileHold";
import { phonePlugin, type FileTags } from "./native";

const now = () => new Date().toISOString().slice(0, 19);

/**
 * Save the user's edit, then write it into the file (docs/plan.md 9b). Written: the edit becomes the file's own tags.
 * Not written (no write access, a format the tag library refuses): the edit stays in the app, shown on top, and
 * the user is told why.
 */
export async function editTrack(t: PhoneTrack, body: LibraryPatch) {
  const e = { ...(t.edit ?? {}) };
  if (body.title !== undefined) e.title = body.title;
  if (body.subtitle !== undefined) e.subtitle = body.subtitle;
  if (body.artists) e.artists = body.artists;
  if (body.genres) e.genres = body.genres;
  if (body.albums) { e.albums = body.albums; e.album = body.albums[0] ?? ""; }
  else if (body.album !== undefined) { e.album = body.album; e.albums = body.album ? [body.album] : []; }
  if (body.year !== undefined) e.year = body.year === null ? null : String(body.year);
  if (body.custom_tags) e.custom = Object.fromEntries(body.custom_tags.filter((c) => c.key).map((c) => [c.key, String(c.value ?? "")]));
  t.edit = e;
  t.resolved = true;
  if (body.thumbnail_base64) t.cover_edit = `data:image/jpeg;base64,${body.thumbnail_base64}`;
  t.updated_at = now();
  saveSoon();
  await writeIntoFile(t, body.thumbnail_base64 ?? undefined);
}

async function writeIntoFile(t: PhoneTrack, cover?: string) {
  const p = phonePlugin();
  if (!p || !t.edit) return;
  const g = { ...t.tags, ...t.edit };
  const removed = Object.keys(t.tags.custom).filter((k) => !(k in g.custom));
  const tags: FileTags = {
    title: g.title ?? "", subtitle: g.subtitle ?? "", album: g.album ?? "", year: g.year ?? "",
    artists: g.artists, genres: g.genres, custom: g.custom, removed, ...(cover ? { cover } : {}),
  };
  const release = holdFile(t.id);
  try {
    const r = await p.writeTags({ uri: t.uri, name: t.name, tags });
    t.tags = { title: g.title, subtitle: g.subtitle, artists: g.artists, album: g.album, albums: g.albums, genres: g.genres, year: g.year, custom: g.custom };
    delete t.edit;
    t.size = r.size;
    saveSoon();
  } catch (e) {
    toastFail("Saved in the app, but the file could not be changed", "Writing tags failed", e);
  } finally {
    release();
  }
}
