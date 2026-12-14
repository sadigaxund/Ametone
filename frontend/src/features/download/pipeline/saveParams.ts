import { rowsToTags } from "@/features/metadata/tags";
import type { SaveBody, SaveParams } from "@/api";
import { useEffects } from "@/stores/downloadEffects";
import { useMeta, type MetaState } from "@/stores/downloadMeta";
import { useSource } from "@/stores/downloadSource";
import { usePreview } from "@/stores/previewStore";
import { currentFx } from "../preview/mixFx";
import { BUILTIN_EQ, toneChanged } from "../effects/eqProfiles";

/** Custom tags as `[{key, value}]`: rows with an empty key or no values are dropped. */
export function getCustomTags(m: Pick<MetaState, "tags" | "delimiter"> = useMeta.getState()): { key: string; value: string }[] {
  return rowsToTags(m.tags, m.delimiter);
}

/** Query params of `/save` and `/save/peek` (pipeline.js:96-125). */
export function buildSaveParams(sessionId: string): SaveParams {
  const fx = useEffects.getState();
  const m = useMeta.getState();
  const src = useSource.getState();
  const pv = usePreview.getState();
  const delim = m.delimiter || ";";
  const p: SaveParams = {
    start_time: pv.start,
    end_time: pv.end,
    trim_silence: fx.trimSilence,
    silence_thresh: Number(fx.silenceThresh),
    eq_preset: fx.eqProfile && !toneChanged(fx, BUILTIN_EQ) && BUILTIN_EQ.some((p) => p.name === fx.eqProfile) ? fx.eqProfile : "",
    mbc_preset: "", // no Compression control; the API keeps the key
    enhance_mode: fx.enhanceMode,
    enhance_intensity: Number(fx.enhanceIntensity),
    normalize: fx.normalize,
    normalize_i: Number(fx.normalizeI),
    fx: JSON.stringify(currentFx()), // the full effect set; the fields above stay for older sidecars
    output_format: m.format,
    session_id: sessionId,
    delimiter: delim,
  };
  if (src.sourceId) p.source_id = src.sourceId;
  else p.url = src.url;
  if (m.title.trim()) p.meta_title = m.title.trim();
  if (m.subtitle.trim()) p.meta_subtitle = m.subtitle.trim();
  if (m.artists.join(delim).trim()) p.meta_artist = m.artists.join(delim).trim();
  if (m.albums.join(delim).trim()) p.meta_album = m.albums.join(delim).trim();
  if (m.genres.join(delim).trim()) p.meta_genre = m.genres.join(delim).trim();
  if (m.year.trim()) p.meta_year = m.year.trim();
  if (m.fnameCustomOn && m.fnameCustom.trim()) p.custom_filename = m.fnameCustom.trim();
  return p;
}

/** The cover is far too large for the query string, so tags + cover go in the body. */
export function buildSaveBody(): SaveBody {
  const extra: { custom_tags?: { key: string; value: string }[]; thumbnail_base64?: string } = {};
  const tags = getCustomTags();
  if (tags.length > 0) extra.custom_tags = tags;
  const b64 = useMeta.getState().thumbBase64;
  if (b64) extra.thumbnail_base64 = b64;
  return { metadata_json: Object.keys(extra).length > 0 ? JSON.stringify(extra) : null };
}
