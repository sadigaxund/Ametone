// Saving (export) and its progress. Effects travel as `fx`: the JSON of the server's fx_chain.Fx, the same object the preview uses.
import { apiGet, apiPost, withQuery } from "./client";
import type { PreviewSource } from "./preview";

export interface SaveParams extends PreviewSource {
  /** JSON of the effect settings (fx_chain.Fx). */
  fx?: string;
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
  meta_subtitle?: string;
  delimiter?: string;
  /** Review Later: the saved track goes into Unresolved (server feature "save-later"). */
  later?: boolean;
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
  /** The library holds the source item whole under any name. */
  has_whole?: boolean;
}

export interface ProgressInfo {
  status: "not_started" | "starting" | "caching" | "processing" | "uploading" | "finished" | "error";
  phase?: string;
  progress: number;
  path?: string;
  filename?: string;
  browser_download?: boolean;
  message?: string;
  /** The saved track in the library (older servers do not say). */
  track_id?: string | null;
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
