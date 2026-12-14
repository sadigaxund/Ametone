// Editor drafts <-> API bodies (legacy library.js `openEdit`, `saveMeta`, `buildFxControls`, `reprocess`).
import type { LibraryItemDetail, LibraryPatch, ReprocessBody, TrackEffects } from "@/api";
import type { CoreFields } from "@/features/metadata/MetadataFields";
import { rowsFromFields, rowsToTags, type TagRow } from "@/features/metadata/tags";
import { EFFECT_DEFAULTS } from "@/stores/downloadEffects";

export interface MetaDraft extends CoreFields {
  tags: TagRow[];
  /** Cover shown in the editor (the track's own cover URL until a new one is picked). */
  coverSrc: string;
  /** New cover to embed; null = keep the file's. */
  coverBase64: string | null;
}

export interface FxDraft {
  eqPreset: string;
  enhanceMode: string;
  enhanceIntensity: string;
  normalizeI: string;
  normalize: boolean;
  trimSilence: boolean;
  original: boolean;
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

/** Saved effects fill the controls; missing ones fall back to the Download defaults (plan T3). */
export function fxFrom(eff: TrackEffects | undefined): FxDraft {
  const e = eff ?? {};
  return {
    eqPreset: e.eq_preset || "",
    enhanceMode: e.enhance_mode || "",
    enhanceIntensity: e.enhance_intensity ? Number(e.enhance_intensity).toFixed(1) : EFFECT_DEFAULTS.enhanceIntensity,
    normalizeI: e.normalize_i ? String(e.normalize_i) : EFFECT_DEFAULTS.normalizeI,
    normalize: e.normalize !== false,
    trimSilence: !!e.trim_silence,
    original: !!e.original,
  };
}

export const toReprocess = (fx: FxDraft): ReprocessBody => ({
  eq_preset: fx.eqPreset || null,
  mbc_preset: "", // plan T1: no Compression control; the contract keeps the key
  enhance_mode: fx.enhanceMode || null,
  enhance_intensity: parseFloat(fx.enhanceIntensity) || 1.5,
  normalize_i: parseFloat(fx.normalizeI) || -16,
  normalize: fx.normalize,
  trim_silence: fx.trimSilence,
  original: fx.original,
});
