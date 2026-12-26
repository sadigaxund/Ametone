import type { Fx } from "./preview";
import { applyChanges, type LibraryChanges, type LibraryList } from "./libraryChanges";
import type { UploadInfo } from "./source";
import { GUEST, guestPath } from "@/app/guest";
import { linkAudioUrl, linkCoverUrl } from "@/features/guest/link";
import { isPhoneLibrary, mediaUrl } from "./server";
import { APP_BUILD } from "@/app/appBuild";
import { linkedFile } from "./local/links";
import { fileSrc } from "./local/native";
import { phoneFetch } from "./local";
import { importForm } from "./uploads";
import { apiDelete, apiGet, apiPatch, apiPost, enc } from "./client";
import { trackKey } from "@/util/trackKey";

export interface CustomTag {
  key: string;
  value: string;
}

export interface LibraryItem {
  id: number;
  track_id: string;
  youtube_id: string;
  title: string;
  /** ID3 TIT3 / Vorbis SUBTITLE, e.g. the work a movement belongs to. */
  subtitle?: string | null;
  album: string;
  albums: string[];
  artists: string[];
  genres: string[];
  year: string | number | null;
  duration: number;
  rel_path: string;
  filename: string;
  play_count: number;
  last_played: string | null;
  favorite: boolean;
  /** Seconds listened to this track, all time (Stats). */
  listened?: number;
  /** Times skipped, all time, and plays in the last 30 days (Stats). */
  skips?: number;
  recent_plays?: number;
  unresolved: boolean;
  /** Its file is not where it was (moved or deleted outside Ametone); `rel_path` is the last place. */
  missing?: number | boolean;
  /** Phone library only: the key of the folder the file is in (`folderKey`). */
  folder?: string;
  created_at: string;
  updated_at: string;
  /** The audio's own version (sidecar `audio_at`): unchanged by tag-only edits. */
  audio_at?: string | null;
  /** The cover picture's own address on the server, once it was seen. */
  cover_hash?: string;
  custom_fields: Record<string, string | string[]>;
  /** The tag separator the track was saved with (its custom tags' values are joined with it); older servers send none. */
  delimiter?: string | null;
  /** A track of someone else's share link, opened in the app: where it lives. Its `id` is made up on
   *  this device (`features/guest/link.ts`), so it never matches a track of your own library. */
  share?: ShareRef;
  /** A phone file opened with the app and in no library (`features/player/openedFile.ts`); its `id` is made up too. */
  file?: { uri: string; name: string; cover?: string };
}

/** A share link's track: the link's server (origin), its token, and the track's id on that server. */
export interface ShareRef {
  base: string;
  token: string;
  id: number;
}

export interface TrackEffects {
  eq_preset?: string | null;
  mbc_preset?: string | null;
  enhance_mode?: string | null;
  enhance_intensity?: number | null;
  normalize_i?: number | null;
  normalize?: boolean;
  trim_silence?: boolean;
  original?: boolean;
  [key: string]: unknown;
}

export interface LibraryItemDetail extends LibraryItem {
  effects: TrackEffects;
}

export interface LibraryPatch {
  title?: string;
  subtitle?: string;
  artists?: string[];
  genres?: string[];
  albums?: string[];
  album?: string;
  year?: string | number | null;
  custom_tags?: CustomTag[];
  delimiter?: string;
  thumbnail_base64?: string;
}

export interface ReprocessBody {
  eq_preset: string | null;
  mbc_preset: string | null;
  enhance_mode: string | null;
  enhance_intensity: number;
  normalize_i: number;
  normalize: boolean;
  trim_silence: boolean;
  original: boolean;
  start_time?: number;
  end_time?: number;
  silence_thresh?: number;
}

export type BatchEditBody =
  | { op: "replace_value"; field: string; match: string; replace: string }
  | { op: "rename_key"; key: string; new_key: string }
  | { op: "delete_key"; key: string };

export interface ImportResult {
  imported: { filename: string; track_id: string; id: number; unresolved?: boolean; source?: string }[];
  errors: { filename: string; error: string }[];
  /** Files that are already in the library (the same file), so they were not copied again. */
  already?: { filename: string; title: string; id: number; track_id?: string; source?: string }[];
}

export type SuggestField = "artist" | "genre" | "album" | "year" | "composer" | "__keys__" | (string & {});

/** The backend stores `favorite` as 0/1; the UI works with booleans. */
const normalise = <T extends { favorite: unknown }>(t: T): T & { favorite: boolean } => ({ ...t, favorite: Boolean(t.favorite) });

/** The library list: with the one the page holds (`have`, its `rev`) only the changes are fetched and applied, else the
 *  whole list. */
export const listLibrary = async (have?: LibraryList<LibraryItem>): Promise<LibraryList<LibraryItem>> => {
  const res = await apiGet<LibraryChanges<LibraryItem>>(have?.rev ? `/library?since=${encodeURIComponent(have.rev)}` : "/library");
  return applyChanges(have, { ...res, items: res.items.map(normalise) });
};
export const getTrack = async (id: number) => normalise(await apiGet<LibraryItemDetail>(`/library/${id}`));
export const patchTrack = async (id: number, body: LibraryPatch) =>
  normalise(await apiPatch<LibraryItemDetail>(`/library/${id}`, body));
/** Moves the track to the Trash (a phone's own library deletes the file). */
/** `trashed.playlists`: the playlists it was taken out of (servers from 2026.12.5; the phone's own library leaves it out). */
export const deleteTrack = (id: number) => apiDelete<{ deleted: boolean; trashed?: { track_id: string; playlists?: string[] } }>(`/library/${id}`);

export interface TrashItem {
  track_id: string;
  title: string;
  artists: string[];
  album: string;
  duration: number;
  /** Unix seconds when it was deleted. */
  at: number;
  days_left: number;
  youtube_id: string;
  /** Bytes of its file (0 or missing from a server before 2026.12.3). */
  size?: number;
  /** "phone": a Music Folder file in the phone's Trash (api/local/trash.ts); else the server's. */
  where?: "phone" | "server";
}
export type TrashList = { items: TrashItem[]; days: number };
// Beside a server, the Android app's Trash also holds Music Folder files: one list, each item
// going back to where it lives. A phone track's id starts with "ph".
const besideServer = () => APP_BUILD && !isPhoneLibrary();
const phoneCall = async <T>(method: string, path: string): Promise<T> => {
  const r = await phoneFetch(method, path, undefined);
  const v = (await r.json()) as T & { detail?: string };
  if (!r.ok) throw new Error(v.detail || `Failed (${r.status})`);
  return v;
};
const onPhone = (trackId: string) => besideServer() && trackId.startsWith("ph");
/** `server` false: a listener's, who has no part in the server's Trash, only in their own phone's. */
export async function listTrash(server = true): Promise<TrashList> {
  if (!server && besideServer()) return phoneCall<TrashList>("GET", "/library/trash").then((d) => ({ ...d, items: d.items.map((i) => ({ ...i, where: "phone" as const })) }));
  const main = await apiGet<TrashList>("/library/trash");
  if (!besideServer()) return main;
  const phone = await phoneCall<TrashList>("GET", "/library/trash").catch(() => ({ items: [], days: main.days }));
  if (!phone.items.length) return main;
  return { days: main.days, items: [...main.items.map((i) => ({ ...i, where: "server" as const })), ...phone.items].sort((a, b) => b.at - a.at) };
}
/** `item`: the track's row as /library lists it, `playlists`: the ones it went back into (servers from 2026.12.5). */
export type Restored = { restored?: boolean; item?: LibraryItem | null; playlists?: string[] };
export const restoreTrack = (trackId: string) => onPhone(trackId)
  ? phoneCall<Restored>("POST", `/library/trash/${encodeURIComponent(trackId)}/restore`)
  : apiPost<Restored>(`/library/trash/${encodeURIComponent(trackId)}/restore`);
export const deleteForever = (trackId: string) => onPhone(trackId)
  ? phoneCall<unknown>("DELETE", `/library/trash/${encodeURIComponent(trackId)}`)
  : apiDelete<unknown>(`/library/trash/${encodeURIComponent(trackId)}`);
export async function emptyTrash() {
  const r = await apiPost<{ deleted: number }>("/library/trash/empty");
  if (besideServer()) r.deleted += (await phoneCall<{ deleted: number }>("POST", "/library/trash/empty").catch(() => ({ deleted: 0 }))).deleted;
  return r;
}
export const rebuildLibrary = () => apiPost<{ indexed: number }>("/library/rebuild");
export const discoverLibrary = (recursive: boolean) =>
  apiPost<{ discovered: number }>("/library/discover", undefined, { query: { recursive } });
/** `later`: Review Later, the files wait in Unresolved. */
export const importFiles = async (files: File[], later = false) =>
  apiPost<ImportResult>("/library/import", await importForm(files.map((file) => ({ file })), undefined, later));
/** Look through the music folder for the files of tracks that lost them. `away`: the folder cannot be reached. */
export const lookForFiles = () => apiPost<{ away: boolean; found: number; missing: number }>("/library/look");
/** Resolve: these tracks go into the library as they are. `ids`: the ones that did (servers from 2026.12.5). */
export const resolveTracks = (ids: number[]) => apiPost<{ resolved: number; ids?: number[] }>("/library/resolve", { ids });
/** Move to Unresolved (server feature "set-aside"). */
export const setTracksAside = (ids: number[]) => apiPost<{ ids: number[] }>("/library/set-aside", { ids });
export const batchEdit = (body: BatchEditBody) =>
  apiPost<{ affected: number; ids: number[] }>("/library/batch-edit", body);
export const markPlayed = (id: number) =>
  apiPost<{ play_count: number; last_played: string }>(`/library/${id}/played`);
export const setFavorite = (id: number, favorite: boolean) =>
  apiPatch<{ favorite: boolean }>(`/library/${id}/favorite`, { favorite });
/** Import's edit mode: the track's original (or, without one, its file) ready in the work cache, as an opened file. */
export const editSource = (id: number) =>
  apiPost<UploadInfo & { has_original: boolean; start_time: number | null; end_time: number | null }>(`/library/${id}/edit-source`);
export const reprocessTrack = (id: number, body: ReprocessBody | { fx: Fx; start_time?: number | null; end_time?: number | null }) =>
  apiPost<LibraryItemDetail>(`/library/${id}/reprocess`, body);

// `?v=` uses encodeURIComponent like the backend's /cache-plan, so cache keys match; URLSearchParams writes "+".
/** A track's cover. `size`: a small copy about that many pixels across (lists 96, cards 300); omit for the original. */
export const coverUrl = (id: number, updatedAt: string, size?: number) =>
  mediaUrl(`${GUEST ? guestPath("/api") : "/library"}/${GUEST ? "cover/" : ""}${id}${GUEST ? "" : "/cover"}?v=${enc(updatedAt || "")}${size ? `&s=${size}&f=1` : ""}`);
/** A track's cover: the picture's shared address when the server gave one (tracks with one picture share a copy in
 *  browsers and offline), else the track's own; "data:," (nothing is asked for) when it has none. Editors use `coverUrl`: they show exactly that file's picture. */
export const trackCoverUrl = (it: Pick<LibraryItem, "id" | "updated_at" | "cover_hash" | "share" | "file">, size?: number) =>
  it.file ? (it.file.cover ? fileSrc(it.file.cover) : "data:,")
  : it.share ? linkCoverUrl(it.share, it.updated_at || "", size)
  : it.cover_hash === "" ? "data:,"
  : it.cover_hash && !GUEST && it.id > 0 && !isPhoneLibrary()
    ? mediaUrl(`/covers/${it.cover_hash}?f=1${size ? `&s=${size}` : ""}`)
    : coverUrl(it.id, it.updated_at || "", size);
/** `t` (the stable track_id) and `v` name the offline copy the service worker may answer with (offline/names.ts). */
/** The version of a track's audio: `audio_at` when only its details changed since, else `updated_at`, written as the index
 *  writes it, so a tag edit does not look like new audio. */
export const audioVersion = (it: Pick<LibraryItem, "updated_at" | "audio_at">) => (it.audio_at || it.updated_at || "").replace("T", " ").slice(0, 19);

export const audioUrl = (it: Pick<LibraryItem, "id" | "updated_at" | "audio_at" | "track_id" | "youtube_id" | "share" | "file">) => {
  if (it.file) return fileSrc(it.file.uri);
  if (it.share) return linkAudioUrl(it.share, it.updated_at || ""); // someone else's link
  // A track uploaded from this phone plays from the phone's file.
  const own = APP_BUILD ? linkedFile(trackKey(it)) : undefined;
  if (own) return fileSrc(own.uri);
  // Guests keep updated_at: their audio is cached for a year at the edge, and a re-tagged file under the same address
  // could mix two versions' byte ranges there. Everyone else: the audio version, so a tag edit keeps offline copies.
  return mediaUrl(`${GUEST ? guestPath(`/api/audio/${it.id}`) : `/library/${it.id}/audio`}?v=${enc(GUEST ? it.updated_at || "" : audioVersion(it))}&t=${enc(trackKey(it) || "")}`);
};

/** What a row, the player and the lock screen show for a tag the file does not have: display only,
 *  the tag stays empty. The same words Browse uses for its group of tracks without a value. */
export const NO_TITLE = "No Title";
export const NO_ARTIST = "No Artist";

/** Display title: "No Title" while the file has none. */
export const trackTitle = (t: Pick<LibraryItem, "title">) => t.title?.trim() || NO_TITLE;

/** Display artists: "A, B", or "No Artist" while the file has none. */
export const artistText = (t: Pick<LibraryItem, "artists">) => t.artists?.join(", ") || NO_ARTIST;

/** A list row's title: "Title · Subtitle" (just the title without one). */
export const rowTitle = (t: Pick<LibraryItem, "title" | "subtitle">) =>
  t.subtitle ? `${trackTitle(t)} · ${t.subtitle}` : trackTitle(t);

export const getSuggestions = (
  q: { field?: SuggestField; kind?: "artist" | "genre"; q: string; limit?: number },
  signal?: AbortSignal,
) => apiGet<{ suggestions: string[] }>("/suggestions", { query: q, signal });

export { enc };

/** Tracks saved with another tag separator than the library's (`dryRun`), or write them again with it. */
export const rewriteSeparator = (dryRun: boolean) => apiPost<{ tracks: number }>(`/library/rewrite-separator?dry_run=${dryRun}`, {});
