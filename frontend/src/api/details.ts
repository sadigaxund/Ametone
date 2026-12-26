// Search Details and History (server features "details"): one song looked up, several in a list, a track's last saves.
import { apiDelete, apiGet, apiPost, apiPut, enc } from "./client";
import type { LibraryPatch } from "./library";

/** One answer to a detail; a picture has its size and a small copy, `same` when the track has it already. */
export interface Answer {
  v: string | string[];
  s: string[];
  w?: number;
  h?: number;
  thumb?: string;
  same?: boolean;
}

/** A song a source knows. */
export interface FoundSong {
  id: string;
  title: string;
  note: string;
  artists: string[];
  album: string;
  year: string;
  /** Seconds, 0 when not known. */
  length: number;
  score: number;
}

export interface DetailsFound {
  state: "good" | "check" | "none";
  why: string;
  match: FoundSong | null;
  matches: FoundSong[];
  /** Cover, Title, Subtitle, Artist, Album, Year, Genre, and tags (Composer, Label, ...). */
  answers: Record<string, Answer[]>;
  failed: string[];
}

export interface SongAsked {
  title: string;
  subtitle: string;
  artists: string[];
  length: number;
  /** Words typed in the search field, in place of the details. */
  q?: string;
  match?: FoundSong;
  /** The library track, for its picture. */
  track?: number;
}

export type CoverSize = [number, number] | null;

export const startDetails = (song: SongAsked) => apiPost<{ id: string; of: number }>("/details/search", song);
export const detailsStatus = (id: string) => apiGet<{ done: number; of: number; result: DetailsFound | null; so_far?: DetailsFound | null; mine_cover: CoverSize }>(`/details/search/${enc(id)}`);
export const stopDetails = (id: string) => apiDelete(`/details/search/${enc(id)}`);
export const foundCover = async (cid: string) => (await apiGet<{ thumbnail_base64: string }>(`/details/cover/${enc(cid)}`)).thumbnail_base64;

export type FillMode = "fill" | "add" | "replace";

/** What was chosen for one detail: ticked or not, which answer, and a tag's name. */
export interface DetailChoice {
  on?: boolean;
  at?: number;
  name?: string;
}

/** A song's own choices; `mode` when it is not the list's. */
export interface SongChoices {
  mode?: FillMode;
  rows?: Record<string, DetailChoice>;
}

export interface PendingSong {
  id: number;
  track_id: string;
  state: "waiting" | "searching" | "good" | "check" | "none" | "saving" | "writing";
  why: string;
  on: boolean;
  picks: SongChoices;
  found?: DetailsFound;
  mine_cover?: CoverSize;
}

export interface PendingStatus {
  rev: number;
  mode: FillMode;
  ids: number[];
  /** Songs not answered yet, and songs on their way into the library. */
  waiting: number;
  saving: number;
  items: PendingSong[];
}

export const pendingStatus = (since: number) => apiGet<PendingStatus>("/details/pending", { query: { since } });
export const addPending = (ids: number[]) => apiPost<PendingStatus & { added: number }>("/details/pending", { ids });
export const pendingDo = (action: "stop" | "discard" | "choose" | "save", body: object = {}) => apiPost<PendingStatus>(`/details/pending/${action}`, body);

/** One song's changes with what they were made from, so a change made elsewhere meanwhile is not undone. */
export interface SongSave {
  id: number;
  payload: LibraryPatch & { base?: LibraryPatch };
  cover?: string;
}

export const detailNames = async () => (await apiGet<{ names: Record<string, string> }>("/details/names")).names;
export const setDetailName = async (detail: string, name: string) => (await apiPut<{ names: Record<string, string> }>("/details/names", { detail, name })).names;

/** One save of a track: `cut` is [start, end or null], `effects` the stored set, `custom:<name>` a tag. */
export interface HistoryEntry {
  at: string;
  who: string;
  what: { field: string; old: unknown; new: unknown }[];
}

export const trackHistory = async (id: number) => (await apiGet<{ items: HistoryEntry[] }>(`/library/${id}/history`)).items;
