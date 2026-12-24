import { create } from "zustand";
import { clearAnalyses } from "./analysisStore";
import { clearPictures } from "./pictureStore";
import { OFFLINE_DIR, parseBase, type Quality } from "./names";

/** One file in the offline folder: what is on disk, and whether it is complete. */
export interface StoredFile {
  base: string;
  quality: Quality;
  have: number;
  complete: boolean;
}

export type TrackState = "stored" | "downloading" | "waiting";
/** What a waiting track waits for. */
export type Why = "space" | "wifi" | "server";

/** Offline state of one track, for the S3 mark and the list headers. */
export interface TrackStatus {
  state: TrackState;
  why?: Why;
  /** "kept": you chose it (pink); "auto": an automatic copy (grey). */
  /** folder: a file in the Music Folder on this phone (linked to the server track): plays from it, never copied. */
  origin: "kept" | "auto" | "folder";
  /** 0..1 while downloading. */
  progress: number;
}

interface OfflineState {
  /** OPFS works here (HTTPS or localhost, a modern browser). */
  supported: boolean;
  /** This start has looked at what is stored: until then nothing is called missing. */
  known: boolean;
  /** Tracks whole on this device, told from its files alone: they always play and are never greyed. */
  here: Set<number>;
  /** The marks. */
  byTrack: Record<number, TrackStatus>;
  usage: { kept: number; auto: number };
  /** Per kept item ("kind:key"): tracks stored, total, still waiting. */
  kept: Record<string, { stored: number; total: number; waiting: number; bytes: number; ids: number[] }>;
  /** Bytes the kept items need beyond the budget (0 when everything fits). */
  missingBytes: number;
  /** Bytes per track id (originals), from the server; for list headers and planning. */
  sizes: Record<number, number>;
  patch: (p: Partial<OfflineState>) => void;
}

export const useOffline = create<OfflineState>((set) => ({
  supported: typeof navigator !== "undefined" && !!navigator.storage?.getDirectory,
  known: typeof navigator === "undefined" || !navigator.storage?.getDirectory,
  here: new Set(),
  byTrack: {},
  usage: { kept: 0, auto: 0 },
  kept: {},
  missingBytes: 0,
  sizes: {},
  patch: (p) => set(p),
}));

export async function offlineDir(): Promise<FileSystemDirectoryHandle> {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(OFFLINE_DIR, { create: true });
}

/** Every track file in the folder, partial ones included. */
export async function listStored(): Promise<StoredFile[]> {
  const dir = await offlineDir();
  const names = new Set<string>();
  const files: { name: string; handle: FileSystemFileHandle }[] = [];
  // `entries()` is in every OPFS browser; the DOM typings this project uses do not list it.
  for await (const [name, handle] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
    names.add(name);
    if (handle.kind === "file") files.push({ name, handle: handle as FileSystemFileHandle });
  }
  const out: StoredFile[] = [];
  for (const { name, handle } of files) {
    const parsed = parseBase(name);
    if (!parsed) continue;
    const have = (await handle.getFile()).size;
    out.push({ base: name, ...parsed, have, complete: names.has(`${name}.ok`) });
  }
  return out;
}

/** Delete a track file and its completion mark. */
export async function removeStored(base: string): Promise<void> {
  const dir = await offlineDir();
  for (const name of [`${base}.ok`, `${base}.etag`, base]) {
    try {
      await dir.removeEntry(name);
    } catch {
      /* already gone, or the worker holds it open: the next sync retries */
    }
  }
}

/** Delete every stored file (Settings > Remove All, which also clears the kept list and turns automatic copies off). */
export async function removeAllStored(): Promise<void> {
  void clearAnalyses();
  void clearPictures();
  const root = await navigator.storage.getDirectory();
  // A download stopped a moment ago can hold its file a little longer: tried again for a second.
  for (let i = 0; i < 5; i++) {
    try {
      return await root.removeEntry(OFFLINE_DIR, { recursive: true });
    } catch (e) {
      if ((e as DOMException).name === "NotFoundError") return; // nothing stored
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}
