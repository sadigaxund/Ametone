// Files dropped anywhere on Import (docs/plan.md 17.4), not only on the drop area: the same rules (one file opens
// here, several files or a folder go into the library). The drop area keeps its own drops (it marks them handled).
import { useEffect, useState } from "react";
import { desktop } from "@/app/desktop";
import { toastError } from "@/app/toast";
import { toastFail } from "@/app/toastFail";
import { importPicked, walkAll } from "@/features/library/folderImport";
import { useImportPrefs } from "@/stores/importPrefs";
import { AUDIO_ACCEPT, toastRejected } from "@/util/audioAccept";
import { uploadLocalFile } from "./actions";

const EXTS = AUDIO_ACCEPT.split(",").filter((x) => x.startsWith("."));
const isAudio = (f: File) => f.type.startsWith("audio/") || EXTS.some((x) => f.name.toLowerCase().endsWith(x));

/** Files from the drop area or the page: one opens here to edit; several go into the library (`library` only). */
export function openDropped(files: File[], library: boolean) {
  if (files.length > 1) {
    if (!library) return toastRejected([{ file: files[0]!, reason: "count" }]);
    return void importPicked(files.map((file) => ({ file, path: file.name })));
  }
  useImportPrefs.setState({ origin: [desktop?.pathForFile?.(files[0]!) ?? ""] }); // the desktop app can delete it later
  void uploadLocalFile(files[0]);
}

const carriesFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");

/** Listens on the whole window while mounted; shows a frame over the page while files are dragged over it. */
export function PageDrop({ library }: { library: boolean }) {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overPage = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault(); // without it the browser opens the file instead of dropping it here
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setOver(false);
      // The drop area (and a folder dropped on it) already took it: it marks the drop handled.
      if (!carriesFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      // Entries must be read during the event; the walk comes after.
      const entries = [...(e.dataTransfer?.items ?? [])].map((it) => it.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (entries.some((x) => x.isDirectory)) {
        if (!library) return toastError("Folders go into a library, and this server saves nothing");
        void walkAll(entries).then(importPicked).catch((err) => toastFail("The import did not work", "Folder import failed", err));
        return;
      }
      const audio = files.filter(isAudio), other = files.filter((f) => !isAudio(f));
      if (other.length) toastRejected(other.map((file) => ({ file, reason: "type" })));
      if (audio.length) openDropped(audio, library);
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", overPage);
    addEventListener("drop", drop);
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", overPage);
      removeEventListener("drop", drop);
    };
  }, [library]);
  if (!over) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-2 z-[var(--z-overlay)] grid place-items-center rounded-ui border-2 border-dashed border-primary bg-bg/70 backdrop-blur-ui">
      <span className="text-lg font-semibold">Drop to import</span>
    </div>
  );
}
