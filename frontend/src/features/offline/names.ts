/**
 * How a stored track is named in the browser's private file storage (OPFS, folder `tracks`).
 * `frontend/public/sw.js` derives the same names from the audio URL, so the two must stay in step:
 * `k<fnv(track_id)>_<fnv(updated_at)>_<quality>` holds the bytes, and `<that>.ok` (JSON: type, size) marks it complete.
 * Keyed by track_id because numeric ids are renumbered when the server rebuilds its index. A re-saved track gets a
 * new `updated_at`, so its old copy simply stops matching and is evicted.
 */
export type Quality = "original" | "compact";

export const OFFLINE_DIR = "tracks";

/** FNV-1a, base 36: short and stable; only needs to tell versions of one track apart. */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export const fileBase = (trackKey: string, updatedAt: string, q: Quality) => `k${fnv(trackKey)}_${fnv(updatedAt || "")}_${q}`;

/** `k1a2b_3c4d_original` -> { quality }; null for anything else in the folder (".ok" marks included). */
export function parseBase(name: string): { quality: Quality } | null {
  const m = /^k[0-9a-z]+_[0-9a-z]+_(original|compact)$/.exec(name);
  return m ? { quality: m[1] as Quality } : null;
}
