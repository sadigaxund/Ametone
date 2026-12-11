import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { FolderOpen } from "lucide-react";
import { Button } from "my-you-eye";
import type { ImportResult } from "@/api";
import { apiPost } from "@/api/client";
import { importForm } from "@/api/uploads";
import { queryClient } from "@/app/queryClient";
import { navigate } from "@/app/router";
import { toastError, toastInfo } from "@/app/toast";
import { libraryKey } from "./data";
import { openReview } from "@/stores/importReview";
import { startReview } from "@/stores/reviewQueue";
import { paths } from "./route";
import { desktop } from "@/app/desktop";
import { deleteOriginals } from "@/features/download/phone/deleteOriginals";

export type Picked = { file: File; path: string };

/** Every file under a dropped folder, subfolders included, each with its path ("Album/CD1/01.flac"). */
async function walk(entry: FileSystemEntry, out: Picked[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, bad) => (entry as FileSystemFileEntry).file(ok, bad));
    out.push({ file, path: entry.fullPath.replace(/^\//, "") });
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((ok, bad) => reader.readEntries(ok, bad));
    if (!batch.length) break; // readEntries hands out at most ~100 at a time
    for (const e of batch) await walk(e, out);
  }
}

/** The page's copy of the server's fingerprint (backend/ametone/dupes.py): sha1 of the size and the first and last
 *  64 KB. null where the browser has no crypto (a plain-http page off this computer). */
async function fingerprint(f: File): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const E = 64 * 1024;
  const parts: BlobPart[] = [String(f.size), f.slice(0, E)];
  if (f.size > 2 * E) parts.push(f.slice(f.size - E));
  const buf = await new Blob(parts).arrayBuffer();
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Every file under dropped entries (folders walked, subfolders included). */
export async function walkAll(entries: FileSystemEntry[]): Promise<Picked[]> {
  const picked: Picked[] = [];
  for (const en of entries) await walk(en, picked);
  return picked;
}

/**
 * A folder or several files (docs/plan.md 15.4c): the review first (files already in the library unticked), then
 * the ticked ones go into the library keeping their folders.
 */
export async function importPicked(picked: Picked[]) {
  const keep = picked.filter((p) => !p.path.split("/").some((part) => part.startsWith(".")));
  if (!keep.length) return;
  let already: Record<string, string> = {};
  try {
    const files = (await Promise.all(keep.map(async (p) => ({ key: p.path, size: p.file.size, fp: await fingerprint(p.file) })))).filter((f) => f.fp);
    if (files.length) already = (await apiPost<{ already: Record<string, string> }>("/library/import/check", { files })).already;
  } catch {
    /* an older server: everything stays ticked, the import itself still skips copies */
  }
  const of = (keys: string[]) => { const on = new Set(keys); return keep.filter((p) => on.has(p.path)); };
  openReview(
    keep.map((p) => ({ key: p.path, path: p.path, size: p.file.size, ...(already[p.path] !== undefined ? { state: "already" as const, already: already[p.path] } : {}) })),
    {
      asIs: async (keys) => { await sendPicked(of(keys), false); },
      later: async (keys) => { await sendPicked(of(keys), true); },
      // Review One by One: the files wait in Unresolved while the editor goes through them, so a Skip or a Stop
      // leaves the rest there (docs/plan.md 30).
      each: async (keys) => {
        try {
          const ids = await sendPicked(of(keys), true, true);
          if (!ids.length) return;
          startReview(ids, window.location.hash.replace(/^#\/?/, "") || "library");
          navigate(paths.edit(ids[0]!));
        } catch (err) {
          toastError(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      },
    },
  );
}

/** Send files to the library keeping their folders (POST /library/import with each path as the file name). `later`:
 *  Review Later, they wait in Unresolved. `quiet`: no toast (a review follows). Returns the ids that came in. */
async function sendPicked(keep: Picked[], later = false, quiet = false): Promise<number[]> {
  if (!keep.length) return [];
  const ids: number[] = [];
  let done = 0, failed = 0, already = 0;
  const inLibrary: File[] = []; // copied in, or already there: their originals may go (Delete After Import)
  // In batches, so a large folder is not one huge request.
  for (let i = 0; i < keep.length; i += 20) {
    const fd = await importForm(keep.slice(i, i + 20).map((p) => ({ file: p.file, name: p.path })), undefined, later);
    const r = await apiPost<ImportResult>("/library/import", fd);
    ids.push(...(r.imported ?? []).map((x) => x.id));
    done += r.imported?.length ?? 0;
    failed += r.errors?.length ?? 0;
    already += r.already?.length ?? 0;
    const took = new Set([...(r.imported ?? []), ...(r.already ?? [])].map((x) => x.source));
    for (const p of keep.slice(i, i + 20)) if (took.has(p.path)) inLibrary.push(p.file);
  }
  void deleteOriginals(inLibrary.map((f) => desktop?.pathForFile?.(f) ?? ""));
  await queryClient.invalidateQueries({ queryKey: libraryKey });
  const same = already ? `${already} already in the library, not copied again.` : "";
  if (quiet && done) return ids;
  if (!done) {
    toastInfo(already ? "Nothing new to import" : "Nothing imported", [same, failed ? `${failed} could not be read.` : ""].filter(Boolean).join(" ") || undefined);
    return ids;
  }
  toastInfo(`${later ? "Sent" : "Imported"} ${done} file${done === 1 ? "" : "s"}${later ? " to Unresolved" : ""}${failed ? `, ${failed} skipped` : ""}`, [later ? "Review them there when you like." : "", same].filter(Boolean).join(" ") || undefined);
  return ids;
}

/**
 * Takes a dropped folder (subfolders included) before the drop zone inside sees it, and imports it into the library
 * keeping its folders. Loose files fall through to the drop zone as before.
 */
export function FolderDrop({ children, onBusy, off }: { children: ReactNode; onBusy?: (b: boolean) => void; off?: boolean }) {
  const drop = async (e: DragEvent) => {
    if (off) return;
    const entries = [...e.dataTransfer.items].map((it) => it.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x);
    if (!entries.some((x) => x.isDirectory)) return;
    e.preventDefault();
    e.stopPropagation();
    onBusy?.(true);
    try {
      const picked: Picked[] = [];
      for (const en of entries) await walk(en, picked);
      await importPicked(picked);
    } catch (err) {
      toastError(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      onBusy?.(false);
    }
  };
  return <div className="contents" onDropCapture={(e) => void drop(e)}>{children}</div>;
}

/** Choose Folder: a whole folder from this device, subfolders included. */
export function ChooseFolder({ after }: { after?: "library" }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pick = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      await importPicked([...list].map((file) => ({ file, path: file.webkitRelativePath || file.name })));
      if (after === "library") navigate("library");
    } catch (err) {
      toastError(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()}><FolderOpen aria-hidden /> Choose Folder</Button>
      <input
        ref={input} type="file" multiple className="hidden" aria-label="Folder to import"
        {...{ webkitdirectory: "", directory: "" }}
        onChange={(e) => void pick(e.target.files).then(() => { e.target.value = ""; })}
      />
    </>
  );
}
