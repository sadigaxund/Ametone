// Tracks of the phone library: folders scanned into tracks, the user's edits, Favorites and plays.
import type { LibraryItem, LibraryPatch } from "../library";
import { phoneDoc, saveSoon, type PhoneDoc, type PhoneFolder, type PhoneTrack } from "./db";
import { phonePlugin, type ScannedFile } from "./native";

const now = () => new Date().toISOString().slice(0, 19);

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(7, "0");
}

/** "A; B", "A / B", "A, B & C"? Only clear separators split (a band called "AC/DC" stays whole). */
const splitNames = (s?: string | null) =>
  s ? s.split(String.fromCharCode(0)).flatMap((x) => x.split(/\s*;\s*|\s+\/\s+/)).map((x) => x.trim()).filter(Boolean) : [];

/** A library item as the server would send it, from a phone track (its edits on top of its tags). */
export function asItem(t: PhoneTrack): LibraryItem {
  const g = { ...t.tags, ...(t.edit ?? {}) };
  return {
    id: t.id, track_id: t.track_id, youtube_id: t.track_id, title: g.title, subtitle: g.subtitle ?? null,
    album: g.album, albums: g.albums, artists: g.artists, genres: g.genres, year: g.year, duration: t.duration,
    rel_path: t.rel, filename: t.name, play_count: t.play_count, last_played: t.last_played, favorite: t.favorite,
    unresolved: false, created_at: t.created_at, updated_at: t.updated_at, custom_fields: g.custom,
    listened: 0, skips: 0, recent_plays: 0,
  };
}

function tagsOf(f: ScannedFile): PhoneTrack["tags"] {
  const album = f.album?.trim() || "";
  const custom: Record<string, string> = {};
  if (f.albumartist && f.albumartist !== splitNames(f.artist)[0]) custom["Album Artist"] = f.albumartist;
  if (f.track) custom.Track = f.track.split("/")[0]!;
  return {
    title: f.title?.trim() || f.name.replace(/\.[^.]+$/, ""), artists: splitNames(f.artist), album,
    albums: album ? [album] : [], genres: splitNames(f.genre), year: f.year?.slice(0, 4) || null, custom,
  };
}

/** Read a folder again: new files come in, gone ones go, changed ones are re-read (edits and plays are kept). */
export async function scanFolder(d: PhoneDoc, folder: PhoneFolder) {
  const p = phonePlugin();
  if (!p) throw new Error("Folders on the phone need the Android app.");
  const { files } = await p.scan({ uri: folder.uri });
  const old = new Map(d.tracks.filter((t) => t.folder === folder.uri).map((t) => [t.uri, t]));
  const kept: PhoneTrack[] = [];
  for (const f of files) {
    // A file whose tags could not be read still comes in: its name becomes the title (it goes to Unresolved later).
    const prev = old.get(f.uri);
    const updated = new Date(f.modified || Date.now()).toISOString().slice(0, 19);
    kept.push({
      ...(prev ?? { id: d.nextId++, favorite: false, play_count: 0, last_played: null, created_at: now() }),
      track_id: prev?.track_id ?? `ph${hash(folder.copiedFrom ?? folder.uri)}${hash(f.rel)}`,
      uri: f.uri, folder: folder.uri, rel: f.rel, name: f.name, size: f.size, cover: f.cover ?? null,
      duration: Math.round(f.duration ?? 0), tags: tagsOf(f), updated_at: prev && prev.updated_at >= updated ? prev.updated_at : updated,
    });
  }
  d.tracks = [...d.tracks.filter((t) => t.folder !== folder.uri), ...kept];
  folder.scanned = now();
  saveSoon();
  return kept.length;
}

/** Add a folder picked on the phone; `copy` keeps a copy inside the app (the files then stay even if moved). */
export async function addFolder(copy: boolean): Promise<number | null> {
  const p = phonePlugin();
  if (!p) throw new Error("Folders on the phone need the Android app.");
  const picked = await p.pickFolder();
  if (!picked.uri) return null;
  const d = await phoneDoc();
  if (d.folders.some((f) => f.uri === picked.uri || f.copiedFrom === picked.uri)) throw new Error("That folder is already in the library.");
  const folder: PhoneFolder = copy
    ? { uri: (await p.copyFolder({ uri: picked.uri, name: picked.name ?? "Folder" })).uri, name: picked.name ?? "Folder", copiedFrom: picked.uri }
    : { uri: picked.uri, name: picked.name ?? "Folder" };
  d.folders.push(folder);
  return scanFolder(d, folder);
}

/** The toast after adding a folder: how many tracks came in, or that none did. */
export const addedText = (n: number) =>
  n ? `Added ${n} track${n === 1 ? "" : "s"}` : "No audio files found in that folder (MP3, FLAC, M4A, OGG, Opus, WAV)";

export async function removeFolder(uri: string) {
  const d = await phoneDoc();
  const f = d.folders.find((x) => x.uri === uri);
  if (!f) return;
  const gone = new Set(d.tracks.filter((t) => t.folder === uri).map((t) => t.track_id));
  d.tracks = d.tracks.filter((t) => t.folder !== uri);
  d.folders = d.folders.filter((x) => x.uri !== uri);
  for (const pl of d.playlists) pl.track_ids = pl.track_ids.filter((id) => !gone.has(id));
  saveSoon();
  await phonePlugin()?.forget({ uri }).catch(() => {});
}

export async function rescanAll() {
  const d = await phoneDoc();
  let n = 0;
  for (const f of d.folders) n += await scanFolder(d, f);
  return n;
}

export function editTrack(t: PhoneTrack, body: LibraryPatch) {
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
  if (body.thumbnail_base64) t.cover_edit = `data:image/jpeg;base64,${body.thumbnail_base64}`;
  t.updated_at = now();
  saveSoon();
}
