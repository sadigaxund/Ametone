// Tracks of the phone library: folders scanned into tracks, the user's edits, Favorites and plays.
import type { LibraryItem, LibraryPatch } from "../library";
import { phoneDoc, saveSoon, type PhoneDoc, type PhoneFolder, type PhoneTrack } from "./db";
import { phonePlugin, type FileTags, type ScannedFile } from "./native";
import { toastError } from "@/app/toast";
import { pruneLinks } from "./links";

const now = () => new Date().toISOString().slice(0, 19);

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36).padStart(7, "0");
}

/** "A; B", "A / B", "A, B & C"? Only clear separators split (a band called "AC/DC" stays whole). */
const splitNames = (s?: string | null) =>
  s ? s.split(String.fromCharCode(0)).flatMap((x) => x.split(/\s*;\s*|\s+\/\s+/)).map((x) => x.trim()).filter(Boolean) : [];

/** A folder's short, stable key (its address hashed): the route and the sidebar use it. */
export const folderKey = (uri: string) => hash(uri);

/** A library item as the server would send it, from a phone track (its edits on top of its tags). */
export function asItem(t: PhoneTrack): LibraryItem {
  const g = { ...t.tags, ...(t.edit ?? {}) };
  return {
    id: t.id, track_id: t.track_id, youtube_id: t.track_id, title: g.title, subtitle: g.subtitle ?? null,
    album: g.album, albums: g.albums, artists: g.artists, genres: g.genres, year: g.year, duration: t.duration,
    rel_path: t.rel, filename: t.name, play_count: t.play_count, last_played: t.last_played, favorite: t.favorite,
    unresolved: !!t.untagged && !t.resolved && !t.edit, folder: folderKey(t.folder), created_at: t.created_at, updated_at: t.updated_at, custom_fields: g.custom,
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

/** A phone track for a file of the folder (`prev`: the same file read before, whose edits and plays stay). */
export function trackFrom(d: PhoneDoc, folder: PhoneFolder, f: ScannedFile, prev?: PhoneTrack): PhoneTrack {
  const updated = new Date(f.modified || Date.now()).toISOString().slice(0, 19);
  return {
    ...(prev ?? { id: d.nextId++, favorite: false, play_count: 0, last_played: null, created_at: now() }),
    track_id: prev?.track_id ?? `ph${hash(folder.copiedFrom ?? folder.uri)}${hash(f.rel)}`,
    uri: f.uri, folder: folder.uri, rel: f.rel, name: f.name, size: f.size, cover: f.cover ?? null,
    duration: Math.round(f.duration ?? 0), tags: tagsOf(f), untagged: !(f.title?.trim() && f.artist?.trim()), updated_at: prev && prev.updated_at >= updated ? prev.updated_at : updated,
  };
}

/** Read a folder again: new files come in, gone ones go, changed ones are re-read (edits and plays are kept). */
export async function scanFolder(d: PhoneDoc, folder: PhoneFolder) {
  const p = phonePlugin();
  if (!p) throw new Error("Folders on the phone need the Android app.");
  const { files } = await p.scan({ uri: folder.uri });
  const old = new Map(d.tracks.filter((t) => t.folder === folder.uri).map((t) => [t.uri, t]));
  const kept: PhoneTrack[] = [];
  // A file whose tags could not be read still comes in: its name becomes the title (it goes to Unresolved later).
  for (const f of files) kept.push(trackFrom(d, folder, f, old.get(f.uri)));
  d.tracks = [...d.tracks.filter((t) => t.folder !== folder.uri), ...kept];
  pruneLinks(d);
  folder.scanned = now();
  saveSoon();
  return kept.length;
}

/** Add a folder picked on the phone. Files stay where they are (folders copied into the app by older builds still work). */
export async function addFolder(): Promise<number | null> {
  const p = phonePlugin();
  if (!p) throw new Error("Folders on the phone need the Android app.");
  const picked = await p.pickFolder();
  if (!picked.uri) return null;
  const d = await phoneDoc();
  // Picking a folder that is already here reads it again (it may have come in empty before).
  const known = d.folders.find((f) => f.uri === picked.uri || f.copiedFrom === picked.uri);
  if (known) return scanFolder(d, known);
  const folder: PhoneFolder = { uri: picked.uri, name: picked.name ?? "Folder" };
  d.folders.push(folder);
  return scanFolder(d, folder);
}

/**
 * The phone's one music folder (docs/plan.md 15.4a/b): pick it; any other folder goes (its files stay on the phone).
 * Returns the tracks read, or null when cancelled. Choosing the same folder again just reads it again.
 */
export async function chooseMusicFolder(): Promise<number | null> {
  const p = phonePlugin();
  if (!p) throw new Error("Folders on the phone need the Android app.");
  const picked = await p.pickFolder();
  if (!picked.uri) return null;
  const d = await phoneDoc();
  let folder = d.folders.find((f) => f.uri === picked.uri || f.copiedFrom === picked.uri);
  if (!folder) {
    folder = { uri: picked.uri, name: picked.name ?? "Folder" };
    d.folders.push(folder);
  }
  for (const f of d.folders.filter((x) => x !== folder)) await removeFolder(f.uri);
  return scanFolder(await phoneDoc(), folder);
}

/** The phone's music folder (the newest, while an older phone library still lists several). */
export async function musicFolder(): Promise<PhoneFolder | null> {
  const d = await phoneDoc();
  return d.folders[d.folders.length - 1] ?? null;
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
  try {
    const r = await p.writeTags({ uri: t.uri, name: t.name, tags });
    t.tags = { title: g.title, subtitle: g.subtitle, artists: g.artists, album: g.album, albums: g.albums, genres: g.genres, year: g.year, custom: g.custom };
    t.untagged = !(g.title && g.artists.length);
    delete t.edit;
    t.size = r.size;
    saveSoon();
  } catch (e) {
    toastError(`Saved in the app, but writing the file failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
