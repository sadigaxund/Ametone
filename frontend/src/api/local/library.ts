// Tracks of the phone library: folders scanned into tracks, the user's edits, Favorites and plays.
import type { LibraryItem } from "../library";
import { phoneDoc, saveSoon, type PhoneDoc, type PhoneFolder, type PhoneTrack } from "./db";
import { phonePlugin, type ScannedFile } from "./native";
import { toastError } from "@/app/toast";
import { pruneLinks } from "./links";
import { matchMoved, replaced } from "./moved";
import { measureMissing } from "./measure";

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
    unresolved: (!!t.untagged || !!t.held) && !t.resolved && !t.edit, folder: folderKey(t.folder), created_at: t.created_at, updated_at: t.updated_at, custom_fields: g.custom,
    listened: 0, skips: 0, recent_plays: 0, ...(t.missing ? { missing: true } : {}),
  };
}

function tagsOf(f: ScannedFile): PhoneTrack["tags"] {
  const album = f.album?.trim() || "";
  const custom: Record<string, string> = {};
  if (f.albumartist && f.albumartist !== splitNames(f.artist)[0]) custom["Album Artist"] = f.albumartist;
  if (f.track) custom.Track = f.track.split("/")[0]!;
  return {
    title: f.title?.trim() || "", artists: splitNames(f.artist), album,
    albums: album ? [album] : [], genres: splitNames(f.genre), year: f.year?.slice(0, 4) || null, custom,
  };
}

/** A new track's id, by its file's place. A track that came from there and is elsewhere now keeps that id (LIB-60). */
function newId(d: PhoneDoc, folder: string, rel: string): string {
  for (let n = 0; ; n++) {
    const id = `ph${folder}${hash(n ? `${rel}\u0000${n}` : rel)}`;
    if (!d.tracks.some((t) => t.track_id === id)) return id;
  }
}

/** A phone track for a file of the folder (`prev`: the same file read before, whose edits and plays stay). */
export function trackFrom(d: PhoneDoc, folder: PhoneFolder, f: ScannedFile, prev?: PhoneTrack): PhoneTrack {
  const updated = new Date(f.modified || Date.now()).toISOString().slice(0, 19);
  return {
    ...(prev ?? { id: d.nextId++, favorite: false, play_count: 0, last_played: null, created_at: now() }),
    missing: undefined,
    track_id: prev?.track_id ?? newId(d, hash(folder.copiedFrom ?? folder.uri), f.rel),
    uri: f.uri, folder: folder.uri, rel: f.rel, name: f.name, size: f.size, modified: f.modified, cover: f.cover ?? null,
    duration: f.duration ? Math.round(f.duration) : prev && prev.size === f.size ? prev.duration : 0, tags: tagsOf(f), untagged: prev?.untagged && !(f.title?.trim() && f.artist?.trim()), updated_at: prev && prev.updated_at >= updated ? prev.updated_at : updated,
  };
}

/**
 * Read a folder again: new files come in, changed ones are re-read (edits and plays are kept), moved and renamed ones
 * are matched with their tracks (moved.ts), and a track whose file is gone stays, marked as missing (LIB-59). Files
 * already read with the same size and time are not opened again (owner 2026-12-11, PHN-31): the plugin lists them as
 * `same` and their tracks stay as they are.
 */
export async function scanFolder(d: PhoneDoc, folder: PhoneFolder) {
  const p = phonePlugin();
  if (!p) throw new Error("A Music Folder on the phone needs the Android app.");
  const old = new Map(d.tracks.filter((t) => t.folder === folder.uri).map((t) => [t.uri, t]));
  const known = [...old.values()].filter((t) => t.modified != null).map((t) => [t.uri, t.size, t.modified, t.cover ?? ""].join("\t"));
  const { files } = await p.scan({ uri: folder.uri, known });
  const kept: PhoneTrack[] = [];
  for (const uri of replaced(old, files)) { // another file took its place
    old.set(`gone:${uri}`, old.get(uri)!);
    old.delete(uri);
  }
  const here = new Set(files.map((f) => f.uri));
  const gone = [...old].filter(([uri]) => !here.has(uri)).map(([, t]) => t);
  const moved = matchMoved(gone, files.filter((f) => !old.has(f.uri)));
  for (const f of files) {
    const prev = old.get(f.uri) ?? moved.get(f.uri);
    if (f.same && prev) { kept.push({ ...prev, rel: f.rel, name: f.name, missing: undefined }); continue; }
    // A file whose tags could not be read still comes in, as it is: the page shows "No Title" / "No Artist" (docs/plan.md 30).
    kept.push(trackFrom(d, folder, f, prev));
  }
  const found = new Set(moved.values());
  for (const t of gone) if (!found.has(t)) kept.push({ ...t, missing: true });
  d.tracks = [...d.tracks.filter((t) => t.folder !== folder.uri), ...kept];
  pruneLinks(d);
  folder.scanned = now();
  saveSoon();
  measureMissing(d); // lengths the tags lack, in the background (PHN-05)
  return kept.filter((t) => !t.missing).length;
}

/**
 * The phone's one music folder (docs/plan.md 15.4a/b): pick it; any other folder goes (its files stay on the phone).
 * Returns the tracks read, or null when cancelled. Choosing the same folder again just reads it again.
 */
export async function chooseMusicFolder(initial?: string): Promise<number | null> {
  const p = phonePlugin();
  if (!p) throw new Error("A Music Folder on the phone needs the Android app.");
  const picked = await p.pickFolder(initial ? { initial } : undefined);
  if (!picked.uri) return null;
  if (picked.kept === false) toastError("Android will forget this folder when the app closes, choose it again then");
  const d = await phoneDoc();
  let folder = d.folders.find((f) => f.uri === picked.uri || f.copiedFrom === picked.uri);
  const isNew = !folder;
  if (!folder) {
    folder = { uri: picked.uri, name: picked.name ?? "Folder" };
    d.folders.push(folder);
  }
  for (const f of d.folders.filter((x) => x !== folder)) await removeFolder(f.uri);
  const n = await scanFolder(await phoneDoc(), folder);
  // A new folder with music in it: the Library asks once what to do with it (FolderQuestion.tsx).
  if (isNew && n > 0) {
    folder.ask = true;
    saveSoon();
  }
  return n;
}

/** The new Music Folder whose question is still open: its name and how many tracks it brought. */
export async function folderQuestion(): Promise<{ uri: string; name: string; count: number } | null> {
  const d = await phoneDoc();
  const f = d.folders.find((x) => x.ask);
  return f ? { uri: f.uri, name: f.name, count: d.tracks.filter((t) => t.folder === f.uri).length } : null;
}

/**
 * The answer, once (owner, 2026-12-08, three choices 2026-12-11): Add as They Are takes every track as it is; Review
 * Later puts every one in Unresolved; Review One by One does that too and the page opens the first one in the editor.
 * Returns the ids of the tracks it left in Unresolved.
 */
export async function answerFolder(uri: string, addAll: boolean): Promise<number[]> {
  const d = await phoneDoc();
  const f = d.folders.find((x) => x.uri === uri);
  if (!f) return [];
  const held: number[] = [];
  for (const t of d.tracks) {
    if (t.folder !== uri || t.resolved || t.edit) continue;
    if (addAll) t.resolved = true;
    else { t.held = true; held.push(t.id); }
  }
  delete f.ask;
  saveSoon();
  return held;
}

/** Add All to Library (Unresolved's header and Add as They Are): these tracks leave Unresolved as they are. */
export async function resolveTracks(ids: number[]) {
  const d = await phoneDoc();
  const on = new Set(ids);
  let n = 0;
  for (const t of d.tracks) if (on.has(t.id) && asItem(t).unresolved) { t.resolved = true; n++; }
  if (n) saveSoon();
  return n;
}

/**
 * The Music Folder as a path on the phone's storage ("Music/Ametone/"), for leaving its files out of the phone's
 * search (they are in the library already). Null for a folder inside the app or not on the main storage.
 */
export async function musicFolderPath(): Promise<string | null> {
  const f = await musicFolder();
  const m = f && /\/tree\/primary%3A([^/]*)$/.exec(f.uri);
  return m ? `${decodeURIComponent(m[1]!).replace(/\/+$/, "")}/` : null;
}

/**
 * The Music Folder this install can no longer read, or null. Android ties folder access to the install, so after a
 * reinstall the library comes back from the backup but its folder does not open until it is chosen again.
 */
export async function lostMusicFolder(): Promise<PhoneFolder | null> {
  const p = phonePlugin();
  const folder = await musicFolder();
  if (!p?.access || !folder) return null;
  const a = await p.access({ uri: folder.uri }).catch(() => null);
  return a && !a.read ? folder : null;
}

/** The phone's music folder (the newest, while an older phone library still lists several). */
export async function musicFolder(): Promise<PhoneFolder | null> {
  const d = await phoneDoc();
  return d.folders[d.folders.length - 1] ?? null;
}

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
