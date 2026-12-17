import { mediaUrl } from "./server";
import { apiDelete, apiGet, apiPatch, apiPost, enc } from "./client";

export interface PlaylistFilter {
  field: string;
  value: string;
  /** Comparison (features/library/rules.ts); absent = "contains", as every rule before 3.3. */
  op?: "contains" | "not" | "gte" | "lte" | "within" | "not_within" | "never";
  /** Days, weeks or months, for `within` / `not_within`. */
  unit?: "d" | "w" | "m";
}

export interface PlaylistSort {
  field?: string;
  dir?: string;
  /** Dynamic playlists: keep only the first N tracks after sorting. */
  limit?: number;
  [key: string]: unknown;
}

export interface PlaylistSummary {
  id: string;
  name: string;
  kind: "manual" | "dynamic";
  filters: PlaylistFilter[];
  sort: PlaylistSort;
  has_cover: boolean;
  count: number;
  position: number;
  updated_at: string;
}

export interface PlaylistDetail extends PlaylistSummary {
  track_ids: string[];
}

export interface PlaylistBody {
  name?: string;
  kind?: "manual" | "dynamic";
  filters?: PlaylistFilter[];
  sort?: PlaylistSort;
  cover_base64?: string | null;
  /** Reorder only: the playlist's track ids in the new order (never adds tracks). */
  track_ids?: string[];
}

export const listPlaylists = () => apiGet<{ items: PlaylistSummary[] }>("/playlists");
/** Ids of this account's playlists that hold the track (`trackKey`). */
export const playlistsHolding = (track: string) =>
  apiGet<{ holding?: string[] }>("/playlists", { query: { holding: track } }).then((r) => r.holding ?? []);
export const getPlaylist = (pid: string) => apiGet<PlaylistDetail>(`/playlists/${enc(pid)}`);
export const createPlaylist = (body: PlaylistBody) => apiPost<PlaylistSummary>("/playlists", body);
export const updatePlaylist = (pid: string, body: PlaylistBody) =>
  apiPatch<PlaylistSummary>(`/playlists/${enc(pid)}`, body);
export const deletePlaylist = (pid: string) =>
  apiDelete<{ deleted: boolean }>(`/playlists/${enc(pid)}`);
export const reorderPlaylists = (ids: string[]) =>
  apiPost<{ ok: boolean }>("/playlists/reorder", { ids });
export const addToPlaylist = (pid: string, trackId: string) =>
  apiPost<PlaylistDetail>(`/playlists/${enc(pid)}/tracks`, { track_id: trackId });
export const removeFromPlaylist = (pid: string, trackId: string) =>
  apiDelete<PlaylistDetail>(`/playlists/${enc(pid)}/tracks/${enc(trackId)}`);
// `?v=` uses encodeURIComponent; URLSearchParams would write spaces as "+".
export const playlistCoverUrl = (pid: string, updatedAt: string, size?: number) =>
  mediaUrl(`/playlists/${enc(pid)}/cover?v=${enc(updatedAt || "")}${size ? `&s=${size}` : ""}`);
export const reorderPlaylistTracks = (pid: string, trackIds: string[]) =>
  apiPatch<PlaylistSummary>(`/playlists/${enc(pid)}`, { track_ids: trackIds });
