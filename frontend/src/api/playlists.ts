import { apiDelete, apiGet, apiPatch, apiPost, enc } from "./client";

export interface PlaylistFilter {
  field: string;
  value: string;
}

export interface PlaylistSort {
  field?: string;
  dir?: string;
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
// `?v=` is `encodeURIComponent(updated_at)` like the legacy UI (URLSearchParams would write spaces as "+").
export const playlistCoverUrl = (pid: string, updatedAt: string) => `/playlists/${enc(pid)}/cover?v=${enc(updatedAt || "")}`;
export const reorderPlaylistTracks = (pid: string, trackIds: string[]) =>
  apiPatch<PlaylistSummary>(`/playlists/${enc(pid)}`, { track_ids: trackIds });
