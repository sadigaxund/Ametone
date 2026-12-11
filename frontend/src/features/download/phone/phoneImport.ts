// Import in the Android app (docs/plan.md 15.4c): files come from the system picker or the This Phone search.
// With a server they are uploaded (one opens in the editor with effects; several go straight into the library);
// in the phone's own library they are copied into the music folder (one through the editor, without effects).
import { confirm } from "@/app/confirm";
import { startReview } from "../review";
import { importFiles } from "@/api";
import { addToMusicFolder } from "@/api/local/importFiles";
import { fileSrc, phonePlugin, type ScannedFile } from "@/api/local/native";
import { isPhoneLibrary, isProcessing } from "@/api/server";
import { queryClient } from "@/app/queryClient";
import { toastError, toastInfo } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { rowsToTags } from "@/features/metadata/tags";
import { useMeta } from "@/stores/downloadMeta";
import { useImportPrefs } from "@/stores/importPrefs";
import { usePhoneImport } from "@/stores/phoneImport";
import { openReview } from "@/stores/importReview";
import { phoneDoc } from "@/api/local/db";
import { openFileAtOnce } from "../source/actions";
import { deleteOriginals } from "./deleteOriginals";

const asFile = async (f: Pick<ScannedFile, "uri" | "name">) => {
  const r = await fetch(fileSrc(f.uri));
  if (!r.ok) throw new Error(`${f.name}: the phone did not give the file`);
  const b = await r.blob();
  return new File([b], f.name, { type: b.type });
};

/** Open one file in Import's editor. */
export async function openPhoneFile(f: Pick<ScannedFile, "uri" | "name">) {
  try {
    // A server (with a library, or processing only) opens it in the editor with effects.
    if (!isPhoneLibrary() || isProcessing()) {
      useImportPrefs.setState({ origin: [f.uri] });
      await openFileAtOnce(f.name, () => asFile(f));
      return;
    }
    const full = "title" in f ? (f as ScannedFile) : await phonePlugin()!.describeFile({ uri: f.uri });
    const cover = full.cover ? fileSrc(full.cover) : "";
    useMeta.getState().resetFields();
    useMeta.getState().patch({
      title: full.title?.trim() || full.name.replace(/\.[^.]+$/, ""),
      artists: full.artist ? [full.artist] : [], albums: full.album ? [full.album] : [],
      genres: full.genre ? [full.genre] : [], year: full.year?.slice(0, 4) ?? "", thumbSrc: cover, thumbBase64: null,
    });
    usePhoneImport.setState({ file: full });
  } catch (e) {
    toastFail("Could not read that file", "Open phone file failed", e);
  }
}

/** Save the open file into the phone's library: copied into the music folder, its details written into the copy. */
export async function savePhoneFile(): Promise<boolean> {
  const f = usePhoneImport.getState().file;
  if (!f) return false;
  // The same file already in the Music Folder (picked from it, or saved before): a second copy only when asked for
  // (2026-12-07: two "Turkish March" files, the second named "(1)").
  const same = (await phoneDoc()).tracks.find((t) => t.name.replace(/ \(\d+\)(\.[^.]+)$/, "$1") === f.name && t.size === f.size);
  if (same && !(await confirm({
    title: "Already in your library",
    description: `"${same.tags?.title || same.name}" is this same file. Save a second copy anyway?`,
    confirmLabel: "Save a Copy", cancelLabel: "Cancel",
  }))) return false;
  usePhoneImport.setState({ saving: true });
  try {
    const m = useMeta.getState();
    const custom = Object.fromEntries(rowsToTags(m.tags, m.delimiter).map((t) => [t.key, t.value]));
    await addToMusicFolder(f, {
      title: m.title.trim(), subtitle: m.subtitle.trim(), album: m.albums[0] ?? "", year: m.year.trim(), artists: m.artists, genres: m.genres,
      custom, removed: [], ...(m.thumbBase64 ? { cover: m.thumbBase64 } : {}),
    });
    // full-refetch: the phone's own lists (read on the device, no download) take the new file.
    await queryClient.invalidateQueries();
    toastInfo("Saved to your Music Folder");
    await deleteOriginals([f.uri]);
    usePhoneImport.setState({ file: null, saving: false });
    useMeta.getState().resetFields();
    return true;
  } catch (e) {
    toastFail("Could not save this file", "Phone save failed", e);
    usePhoneImport.setState({ saving: false });
    return false;
  }
}

/** Several files: the review first (tags known here: Ready or Needs Details; in the phone's own library, a file of
 *  the same name and size as one already there shows as Already in Library). */
export async function reviewPhoneFiles(files: ScannedFile[]) {
  const have = isPhoneLibrary() ? new Set((await phoneDoc()).tracks.map((t) => `${t.name}|${t.size}`)) : new Set<string>();
  openReview(
    files.map((f) => ({
      key: f.uri, path: f.name, size: f.size,
      state: have.has(`${f.name}|${f.size}`) ? "already" as const : f.title?.trim() && f.artist?.trim() ? "ready" as const : "needs" as const,
    })),
    {
      asIs: async (keys) => { const on = new Set(keys); await importPhoneFiles(files.filter((f) => on.has(f.uri))); },
      later: async (keys) => { const on = new Set(keys); await importPhoneFiles(files.filter((f) => on.has(f.uri)), true); },
      each: async (keys) => { const on = new Set(keys); await startReview(files.filter((f) => on.has(f.uri)).map((file) => ({ file }))); },
    },
  );
}

/** Several files at once: straight into the library as they are (docs/plan.md 30); `later` (Review Later, a skipped
 *  file) puts them in Unresolved instead; `quiet` says nothing. */
export async function importPhoneFiles(files: Pick<ScannedFile, "uri" | "name">[], later = false, quiet = false) {
  const done: string[] = [];
  const failed: string[] = [];
  let same = 0;
  for (const f of files) {
    try {
      if (isPhoneLibrary()) await addToMusicFolder(f, undefined, later);
      else {
        const r = await importFiles([await asFile(f)], later);
        if (!r.imported.length && !r.already?.length) throw new Error(r.errors[0]?.error ?? "not taken");
        if (!r.imported.length) same++;
      }
      done.push(f.uri);
    } catch (e) {
      console.warn("Phone import failed", f.name, e);
      failed.push(f.name);
    }
  }
  // full-refetch: several files went into the library at once.
  await queryClient.invalidateQueries();
  const n = done.length - same;
  if (!quiet) {
    if (n) toastInfo(later ? `Sent ${n} file${n === 1 ? "" : "s"} to Unresolved` : `Imported ${n} file${n === 1 ? "" : "s"}`);
    else if (!failed.length) toastInfo(same ? "Nothing new to import, all are in the library" : "Nothing new to import");
    if (failed.length) toastError(`${failed.length} file${failed.length === 1 ? "" : "s"} not imported`);
  }
  await deleteOriginals(done); // only files whose copy is in the library
}
