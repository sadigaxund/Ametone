import type { MetaState } from "@/stores/downloadMeta";
import type { SourceState } from "@/stores/downloadSource";
import { getCustomTags } from "../pipeline/saveParams";

/** `Auto` mirrors the backend: lossless source => FLAC, otherwise MP3. */
export function resolvedExt(format: MetaState["format"], lossless: SourceState["lossless"]): string {
  return format === "auto" ? (lossless ? "flac" : "mp3") : format;
}

/** `Title (FirstAlbum) - Artist1, Artist2 (Composer)`; the right part is omitted when empty. */
export function autoFilenameBase(m: Pick<MetaState, "title" | "artists" | "albums" | "tags" | "delimiter">): string {
  const title = m.title.trim() || "Title";
  const artist = m.artists.length > 0 ? m.artists.join(", ") : "";
  const album = (m.albums[0] ?? "").trim();
  const composer = getCustomTags(m).find((t) => t.key.toLowerCase() === "composer")?.value ?? "";
  const parts = [album ? `${title} (${album})` : title];
  if (artist || composer) {
    let right = artist;
    if (composer) right = right ? `${right} (${composer})` : composer;
    parts.push(right);
  }
  return parts.join(" - ");
}

export function currentFilenameBase(m: MetaState): string {
  if (m.fnameCustomOn) {
    const v = m.fnameCustom.trim();
    if (v) return v;
  }
  return autoFilenameBase(m);
}
