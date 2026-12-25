import { apiGet, apiPost } from "./client";
import { phoneAnswers } from "./server";
import { PIECES_ABOVE, postFormProgress, uploadInPieces } from "./uploads";

export interface SourceSearchResult {
  video_id: string;
  source?: string;
  url: string;
  title: string;
  author: string;
  duration: number;
  thumbnail: string;
}

export interface SourceInfo {
  video_id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration: number;
  upload_date?: string;
  view_count?: number;
  channel_id?: string;
  /** Id of the source plugin that resolved the link. */
  source?: string;
  /** Every artist, as the plugin names them (never split from `author`). */
  artists?: string[];
  album?: string;
  /** Track number on its album. */
  track?: number | string;
  can_preview: boolean;
  limit_reason?: string;
}

export interface UploadInfo {
  video_id: string;
  is_upload: boolean;
  title: string;
  author: string;
  album: string;
  year: string;
  genre: string;
  composer: string;
  subtitle?: string | null;
  duration: number;
  thumbnail: string | null;
  lossless: boolean;
  src_ext: string;
}

export interface CacheStatus {
  cached: boolean;
  progress: number;
  status: "idle" | "caching" | "done" | "error";
  message?: string;
}

export interface SilenceInfo {
  leading_silence: number;
  trailing_silence: number;
  error?: string;
}

export const sourceSearch = (q: string, source?: string) =>
  apiGet<{ results: SourceSearchResult[] }>("/source-search", { query: { q, ...(source ? { source } : {}) } });
export const searchSource = (url: string) => apiGet<SourceInfo>("/search", { query: { url } });
/** The tracks of a link to several, to pick from; `results: null` when it names one track. `total`: how many it holds
 *  when only the first are here. 410: private or gone. */
/** "list" or "one" from the link's address alone, "" when no plugin tells, and the source it belongs to (older servers
 *  do not say); quick, so it waits at most 2 s. */
export const sourceKind = (url: string) =>
  apiGet<{ kind: "list" | "one" | ""; source?: string }>("/source-kind", { query: { url }, signal: AbortSignal.timeout(2000) });
export const sourceItems = (url: string) =>
  apiGet<{ results: SourceSearchResult[] | null; total?: number }>("/source-items", { query: { url }, patient: true });
export const getCacheStatus = (url: string) =>
  apiGet<CacheStatus>("/cache-status", { query: { url } });
export const uploadSource = async (file: File, opts: { signal?: AbortSignal; onProgress?: (sent: number, total: number) => void } = {}) => {
  const fd = new FormData();
  if (file.size > PIECES_ABOVE) {
    fd.append("staged", await uploadInPieces(file, undefined, opts.onProgress, opts.signal));
    return apiPost<UploadInfo>("/upload", fd, { signal: opts.signal });
  }
  fd.append("file", file);
  if (opts.onProgress && !phoneAnswers("/upload")) return postFormProgress<UploadInfo>("/upload", fd, opts.onProgress, opts.signal);
  return apiPost<UploadInfo>("/upload", fd, { signal: opts.signal });
};
export const getSilenceInfo = (q: { url?: string; source_id?: string; silence_thresh: number }) =>
  apiGet<SilenceInfo>("/silence-info", { query: q, patient: true });
