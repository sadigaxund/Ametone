// Saving on a processing-only server (api/processing.ts): the server renders the track with its details and effects
// and keeps nothing; the app takes the finished file into its Music Folder, where it joins the phone's library.
import { apiUrl, authHeaders } from "@/api/server";
import { downloadFileUrl } from "@/api/save";
import { phoneDoc, saveSoon } from "@/api/local/db";
import { chooseMusicFolder, musicFolder, trackFrom } from "@/api/local/library";
import { phonePlugin } from "@/api/local/native";
import { NO_FOLDER_PICKER, usePickers } from "@/api/local/pickers";
import { queryClient } from "@/app/queryClient";

/** Take the rendered file at `path` on the server into the Music Folder (asks for the folder when none is chosen);
 *  `later` (Review Later) holds it in Unresolved. */
export async function keepProcessed(path: string, filename: string, later = false): Promise<string> {
  const p = phonePlugin();
  if (!p) throw new Error("Saving into the Music Folder needs the Android app.");
  let folder = await musicFolder();
  if (!folder) {
    if (usePickers.getState().noFolder) throw new Error(`${NO_FOLDER_PICKER} There is no Music Folder to save into.`);
    if ((await chooseMusicFolder()) === null) throw new Error("Choose a Music Folder to save into.");
    folder = await musicFolder();
    if (!folder) throw new Error("Choose a Music Folder to save into.");
  }
  // The file already carries its tags and cover (the server wrote them): no tags passed, nothing rewritten.
  const file = await p.downloadInto({ folder: folder.uri, url: apiUrl(downloadFileUrl(path, filename)), name: filename, headers: authHeaders() });
  const d = await phoneDoc();
  const prev = d.tracks.find((t) => t.folder === folder.uri && t.rel === file.rel);
  const t = trackFrom(d, folder, file, prev);
  if (later) t.held = true;
  if (prev) Object.assign(prev, t);
  else d.tracks.push(t);
  saveSoon();
  // full-refetch: the phone's own lists (read on the device, no download) take the new file.
  await queryClient.invalidateQueries();
  return folder.name;
}
