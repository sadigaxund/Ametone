// Import on the phone (docs/plan.md 15.4c): a file is copied into the music folder and becomes a phone track at once.
// Its details are then saved like an edit (written into the copy). The original is left alone unless the caller
// deletes it afterwards (Delete After Import).
import type { LibraryItem } from "../library";
import { phoneDoc, saveSoon, type PhoneTrack } from "./db";
import { asItem, folderKey, musicFolder, trackFrom } from "./library";
import { phonePlugin, type FileTags, type ScannedFile } from "./native";

export class NoMusicFolder extends Error {
  constructor() {
    super("Choose your Music Folder first (Settings › Library): imports are copied into it.");
  }
}

/**
 * Copy one file into the music folder; returns the new track as a library item. With `tags` (the editor's details)
 * they are written into the copy as it is made and become the track's tags. `later`: Review Later, it waits in Unresolved.
 */
export async function addToMusicFolder(f: Pick<ScannedFile, "uri" | "name" | "cover" | "duration">, tags?: FileTags, later = false): Promise<LibraryItem> {
  const p = phonePlugin();
  if (!p) throw new Error("Importing on the phone needs the Android app.");
  const folder = await musicFolder();
  if (!folder) throw new NoMusicFolder();
  const copy = await p.copyInto({ folder: folder.uri, from: f.uri, name: f.name, tags }).catch((e: unknown) => {
    // A folder picked before the app asked to write (or whose access was taken back) cannot take new files.
    if (/Permission Denial|SecurityException/i.test(String(e instanceof Error ? e.message : e)))
      throw new Error(`Ametone may not write into "${folder.name}". Choose it again in Settings › Library (Change Folder) and allow access.`);
    throw e;
  });
  // The picked file's length stands in if the copy's could not be read.
  if (!copy.duration && f.duration) copy.duration = f.duration;
  const d = await phoneDoc();
  // A kind the tag writer cannot handle (AMR, raw AAC: owner, 2026-12-08) went in as it was: the details stay in the
  // app as an edit, like a write that failed.
  const inApp = !!tags && copy.tagsWritten === false;
  const t: PhoneTrack = trackFrom(d, folder, tags && !inApp ? { ...copy, title: tags.title, artist: tags.artists.join(", "), album: tags.album, genre: tags.genres.join(", "), year: tags.year, cover: f.cover } : copy);
  if (tags && inApp) {
    t.edit = { ...t.tags, title: tags.title, subtitle: tags.subtitle, artists: tags.artists, album: tags.album, albums: tags.album ? [tags.album] : [], genres: tags.genres, year: tags.year || null, custom: tags.custom };
    t.resolved = true;
    if (tags.cover) t.cover_edit = `data:image/jpeg;base64,${tags.cover}`;
  } else if (tags) {
    t.tags = { title: tags.title, subtitle: tags.subtitle, artists: tags.artists, album: tags.album, albums: tags.album ? [tags.album] : [], genres: tags.genres, year: tags.year || null, custom: tags.custom };
    if (tags.cover) t.cover_edit = `data:image/jpeg;base64,${tags.cover}`;
  }
  if (later) t.held = true;
  d.tracks.push(t);
  saveSoon();
  return asItem(t);
}

export { folderKey };
