// Save to Music Folder (docs/plan.md 15.7): server tracks become real files in the Music Folder on this phone (the
// Android app beside a server). Each file is the server's original, its details written in as the library shows them
// (a server edit may still wait to reach the file), and it is linked to its server track: the library shows it once,
// it plays from the folder, it is never also copied for offline, and it stays when the app leaves the server.
import { audioUrl, getLibrarySizes, type LibraryItem } from "@/api";
import { phoneDoc, saveSoon } from "@/api/local/db";
import { chooseMusicFolder, musicFolder, trackFrom } from "@/api/local/library";
import { link, linkedFile } from "@/api/local/links";
import { phonePlugin } from "@/api/local/native";
import { authHeaders, isPhoneLibrary } from "@/api/server";
import { APP_BUILD } from "@/app/appBuild";
import { confirm } from "@/app/confirm";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { playDoneSound } from "@/features/ambient/done";
import { scheduleSync } from "@/features/offline/sync";

/** Save to Music Folder is offered: the Android app, on a server. */
export const canSaveToFolder = () => APP_BUILD && !isPhoneLibrary() && !!phonePlugin();

/** Server tracks of `items` not in the Music Folder yet. */
export const notInFolder = (items: LibraryItem[]) => items.filter((it) => it.id > 0 && !linkedFile(it.track_id || it.youtube_id));

const fmt = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);

let running = false;

/** Save `items` (a track, or a list as shown) into the Music Folder; asks for the folder first when none is chosen. */
export async function saveToFolder(items: LibraryItem[], what: string) {
  const p = phonePlugin();
  if (!p || running) return;
  const todo = notInFolder(items);
  if (!todo.length) {
    toastInfo(items.length === 1 ? "Already in your Music Folder" : "Every track is already in your Music Folder");
    return;
  }
  let folder = await musicFolder();
  if (!folder) {
    if ((await chooseMusicFolder().catch(() => null)) === null) return;
    folder = await musicFolder();
    if (!folder) return;
  }
  const { sizes } = await getLibrarySizes().catch(() => ({ sizes: {} as Record<string, number> }));
  const bytes = todo.reduce((a, it) => a + (sizes[it.id] ?? 0), 0);
  const n = todo.length;
  const ok = await confirm({
    title: `Save ${what} to your Music Folder?`,
    description: `${n} track${n === 1 ? "" : "s"}${bytes ? `, ${fmt(bytes)}` : ""}, into "${folder.name}". They become files on this phone and play from there. Tracks already in the folder are skipped.`,
    confirmLabel: "Save",
  });
  if (!ok) return;
  running = true;
  if (n > 1) toastInfo(`Saving ${n} tracks, you can keep using the app`);
  let saved = 0;
  let failed = 0;
  try {
    for (const it of todo) {
      try {
        const ext = /\.[a-z0-9]+$/i.exec(it.filename)?.[0] ?? ".mp3";
        const name = (it.filename || `${it.artists.join(", ") || "Unknown"} - ${it.title}${ext}`).split("/").pop()!;
        const file = await p.downloadInto({
          folder: folder.uri, url: audioUrl(it), name, headers: authHeaders(),
          tags: { title: it.title, subtitle: it.subtitle ?? "", album: it.albums[0] ?? it.album ?? "", year: it.year == null ? "" : String(it.year), artists: it.artists, genres: it.genres, custom: {}, removed: [] },
        });
        const d = await phoneDoc();
        const t = trackFrom(d, folder, file);
        d.tracks.push(t);
        link(d, it.track_id || it.youtube_id, t);
        saveSoon();
        saved++;
      } catch (e) {
        failed++;
        console.warn("Save to Music Folder failed", e);
      }
    }
  } finally {
    running = false;
  }
  // full-refetch: several tracks were copied into the phone's Music Folder (the phone's own lists, read on the device).
  await queryClient.invalidateQueries();
  scheduleSync(300); // offline copies of what is now in the folder are not needed any more
  if (saved) void playDoneSound(); // the same drop as a finished Import (IMP-57); silent while music plays
  if (saved) toastInfo(`Saved ${saved} track${saved === 1 ? "" : "s"} to your Music Folder`);
  if (failed) toastError(`${failed} track${failed === 1 ? "" : "s"} not saved to your Music Folder`);
}
