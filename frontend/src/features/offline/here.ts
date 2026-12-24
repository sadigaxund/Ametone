import { audioVersion, type LibraryItem } from "@/api";
import { trackKey } from "@/features/library/filter";
import { fileBase, type Quality } from "./names";
import { useOfflinePrefs } from "./prefs";
import type { StoredFile } from "./store";

/** The whole copies of each track on this device, by quality, told from the files alone. */
export type Here = Map<number, Partial<Record<Quality, number>>>;

export function filesPerTrack(items: LibraryItem[], stored: StoredFile[]): Here {
  const have = new Map(stored.filter((f) => f.complete).map((f) => [f.base, f.have]));
  const out: Here = new Map();
  if (!have.size) return out;
  for (const it of items) {
    if (it.id <= 0) continue;
    const base = fileBase(trackKey(it), audioVersion(it), "original");
    const original = have.get(base), compact = have.get(base.replace(/original$/, "compact"));
    if (original !== undefined || compact !== undefined) out.set(it.id, { original, compact });
  }
  return out;
}

/** The part of a file's name that names its track, whatever its version and quality. */
export const trackPart = (base: string) => base.split("_")[0]!;

/** On mobile data with "Wi-Fi Only", nothing downloads (only Android tells the two apart). */
export function networkAllows(): boolean {
  if (useOfflinePrefs.getState().downloadOn === "any") return true;
  const type = (navigator as unknown as { connection?: { type?: string } }).connection?.type;
  return type !== "cellular";
}
