import { audioVersion, type LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import type { Plan } from "./plan";
import { useOfflinePrefs } from "./prefs";
import type { StoredFile } from "./store";

/** The tracks with a complete copy on this device, told from its files alone, and how large they are. */
export function tracksHere(items: LibraryItem[], stored: StoredFile[], quality: Quality): { ids: number[]; sizes: Record<string, number> } {
  const have = new Map(stored.filter((f) => f.complete).map((f) => [f.base, f.have]));
  const ids: number[] = [], sizes: Record<string, number> = {};
  for (const it of items) {
    const size = have.get(fileBase(trackKey(it), audioVersion(it), quality));
    if (size === undefined) continue;
    ids.push(it.id);
    sizes[String(it.id)] = size;
  }
  return { ids, sizes };
}

/** The plan's files that are on disk, whole or in part. */
export const filesOf = (p: Plan, stored: StoredFile[]) => {
  const bases = new Set(p.entries.map((e) => e.base));
  return new Map(stored.filter((f) => bases.has(f.base)).map((f) => [f.base, f]));
};

/** On mobile data with "Wi-Fi Only", nothing downloads (only Android tells the two apart). */
export function networkAllows(): boolean {
  if (useOfflinePrefs.getState().downloadOn === "any") return true;
  const type = (navigator as unknown as { connection?: { type?: string } }).connection?.type;
  return type !== "cellular";
}
