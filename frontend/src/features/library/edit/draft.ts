// The editor's details as a draft, and back as a PATCH body.
import type { LibraryItemDetail, LibraryPatch } from "@/api";
import type { CoreFields } from "@/features/metadata/MetadataFields";
import { rowsFromFields, rowsToTags, type TagRow } from "@/features/metadata/tags";

export interface MetaDraft extends CoreFields {
  tags: TagRow[];
  /** Cover shown in the editor (the track's own cover URL until a new one is picked). */
  coverSrc: string;
  /** New cover to embed; null = keep the file's. */
  coverBase64: string | null;
}

export const albumsOf = (d: Pick<LibraryItemDetail, "albums" | "album">): string[] =>
  d.albums && d.albums.length ? [...d.albums] : d.album ? [d.album] : [];

export const metaFrom = (d: LibraryItemDetail, coverSrc: string): MetaDraft => ({
  title: d.title || "",
  subtitle: d.subtitle || "",
  artists: [...(d.artists ?? [])],
  genres: [...(d.genres ?? [])],
  albums: albumsOf(d),
  year: d.year == null ? "" : String(d.year),
  tags: rowsFromFields(d.custom_fields, d.delimiter),
  coverSrc,
  coverBase64: null,
});

/** `PATCH /library/{id}`: the first album is the canonical `album` tag, the whole list is `albums`. */
export function toPatch(m: MetaDraft, delimiter: string): LibraryPatch {
  const body: LibraryPatch = {
    title: m.title.trim(),
    subtitle: m.subtitle.trim(),
    artists: m.artists,
    genres: m.genres,
    albums: m.albums,
    album: m.albums[0] ?? "",
    year: m.year.trim(),
    custom_tags: rowsToTags(m.tags, delimiter),
    delimiter: delimiter || ";",
  };
  if (m.coverBase64) body.thumbnail_base64 = m.coverBase64;
  return body;
}
