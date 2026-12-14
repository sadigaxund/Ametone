/** File names in OPFS (`tracks/`), the same in public/sw.js: `k<fnv(track_id)>_<fnv(audio version)>_<quality>`, plus
 *  `.ok` when complete and `.etag` while downloading. A new audio version makes the old copy stale. */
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

/** The same track and version in the other quality. */
export function otherQuality(base: string): string {
  return base.replace(/_(original|compact)$/, (_, q: string) => (q === "original" ? "_compact" : "_original"));
}
