import { apiGet, apiPost, withQuery } from "./client";

export interface EffectParams {
  eq_preset?: string;
  mbc_preset?: string;
  normalize?: boolean;
  normalize_i?: number;
  enhance_mode?: string;
  enhance_intensity?: number;
  original?: boolean;
  turbo?: boolean;
  quality?: "hq" | "fast";
}

export interface StreamSource {
  url?: string;
  source_id?: string;
}

/** `<audio src>` for the live preview. */
export const streamUrl = (src: StreamSource, fx: EffectParams) =>
  withQuery("/stream", { ...src, ...fx });

export interface RenderStatus {
  status: "idle" | "preparing" | "queued" | "rendering" | "done" | "error" | "cancelled";
  percent: number;
  /** Output seconds already written (the streamable part of the mix). */
  rendered_seconds: number;
  duration: number;
  streamable: boolean;
  /** Source download percent while `preparing`. */
  cache_percent?: number;
  /** Place in the render queue while `queued` (0 = next). */
  queue_position?: number;
  message?: string;
  /** Tail renders only: the source second the server started at (an older server omits it). */
  from?: number;
}

const statusPath = (previewUrl: string, route: string) => previewUrl.replace("/stream?", `/stream/${route}?`);
const audiblePath = (path: string, audible?: boolean) => (audible ? `${path}&audible=true` : path);
/** Render progress of one mix (`previewUrl` is the `/stream?...` URL). `audible` tells the scheduler this is the mix being listened to. */
export const previewStatus = (previewUrl: string, opts: { audible?: boolean; signal?: AbortSignal } = {}) =>
  apiGet<RenderStatus>(audiblePath(statusPath(previewUrl, "status"), opts.audible), { signal: opts.signal });
/** Start (or join) the render of a mix without streaming it; `audible` jumps the render queue. */
export const previewPrepare = (previewUrl: string, audible?: boolean) =>
  apiPost<RenderStatus>(audiblePath(statusPath(previewUrl, "prepare"), audible));
/** Cancel the render of a mix (queued or running): used when the mix is removed. */
export const previewCancel = (previewUrl: string) => apiPost<{ cancelled: number }>(statusPath(previewUrl, "cancel"));

export interface SaveParams extends StreamSource, EffectParams {
  session_id?: string;
  start_time?: number;
  end_time?: number;
  trim_silence?: boolean;
  silence_thresh?: number;
  custom_filename?: string;
  meta_title?: string;
  meta_artist?: string;
  meta_album?: string;
  meta_composer?: string;
  delimiter?: string;
  [key: string]: string | number | boolean | undefined;
}

export interface SaveBody {
  /** JSON string of `{custom_tags:[{key,value}], thumbnail_base64?}` or null. */
  metadata_json: string | null;
}

export interface SaveResult {
  status: string;
  message: string;
  browser_download?: boolean;
  download_path?: string;
  path?: string;
  filename?: string;
}

export interface SavePeek {
  exists: boolean;
  track_id?: string;
  title?: string;
  filename?: string;
}

export interface ProgressInfo {
  status: "not_started" | "starting" | "caching" | "processing" | "finished" | "error";
  phase?: string;
  progress: number;
  path?: string;
  filename?: string;
  browser_download?: boolean;
  message?: string;
}

export const save = (p: SaveParams, body: SaveBody) =>
  apiPost<SaveResult>("/save", body, { query: p });
export const savePeek = (p: SaveParams, body: SaveBody) =>
  apiPost<SavePeek>("/save/peek", body, { query: p });
export const getProgress = (sessionId: string, signal?: AbortSignal) =>
  apiGet<ProgressInfo>(`/progress/${encodeURIComponent(sessionId)}`, { signal });
export const downloadFileUrl = (path: string, filename: string) =>
  withQuery("/download-file", { path, filename });
export const clearPreviewCache = (url?: string) =>
  apiPost<{ removed: number }>("/preview-cache/clear", undefined, { query: { url } });
