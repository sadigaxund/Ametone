// Import on the phone (docs/plan.md 15.4c): a file is copied into the music folder and becomes a phone track at once.
// Its details are then saved like an edit (written into the copy). The original is left alone unless the caller
// deletes it afterwards (Delete After Import).
import type { LibraryItem } from "../library";
import { phoneDoc, saveSoon, type PhoneTrack } from "./db";
import { asItem, folderKey, musicFolder, trackFrom } from "./library";
import { phonePlugin, type ScannedFile } from "./native";

export class NoMusicFolder extends Error {
  constructor() {
    super("Choose your Music Folder first (Settings › Library): imports are copied into it.");
  }
}

/** Copy one file into the music folder; returns the new track as a library item. */
export async function addToMusicFolder(f: Pick<ScannedFile, "uri" | "name">): Promise<LibraryItem> {
  const p = phonePlugin();
  if (!p) throw new Error("Importing on the phone needs the Android app.");
  const folder = await musicFolder();
  if (!folder) throw new NoMusicFolder();
  const copy = await p.copyInto({ folder: folder.uri, from: f.uri, name: f.name });
  const d = await phoneDoc();
  const t: PhoneTrack = trackFrom(d, folder, copy);
  d.tracks.push(t);
  saveSoon();
  return asItem(t);
}

export { folderKey };
