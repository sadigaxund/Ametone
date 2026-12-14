// The phone library's data, kept in this app's IndexedDB: one document, loaded once and
// written back shortly after each change.
import type { PlaylistDetail } from "../playlists";
import type { PhoneTrashed } from "./trash";
import type { Pin } from "../pins";

export interface PhoneTrack {
  id: number;
  track_id: string;
  uri: string;
  folder: string;
  rel: string;
  name: string;
  size: number;
  /** The file's last-modified time when it was read: a rescan skips a file with the same size and time. */
  modified?: number;
  cover: string | null;
  duration: number;
  created_at: string;
  updated_at: string;
  /** Read from the file; `edit` holds the user's changes on top (the file itself is not written). */
  tags: { title: string; subtitle?: string; artists: string[]; album: string; albums: string[]; genres: string[]; year: string | null; custom: Record<string, string> };
  edit?: Partial<PhoneTrack["tags"]>;
  /** A cover chosen in the editor (data URL), shown instead of the file's. */
  cover_edit?: string | null;
  /** Older installs only: the file had no title or artist tag and waits in Unresolved until its details are saved. New files are never marked. */
  untagged?: boolean;
  /** Its file was not in the folder at the last scan (moved or deleted outside the app): it keeps its place (LIB-59). */
  missing?: boolean;
  /** Its details were saved here once: it stays out of Unresolved, as on the server. */
  resolved?: boolean;
  /** Review Later was chosen (a new Music Folder, a file skipped in a review): it waits in Unresolved, tagged or not. */
  held?: boolean;
  /** Moved to Unresolved from the library: there until it is resolved or its details are saved. */
  aside?: boolean;
  favorite: boolean;
  play_count: number;
  last_played: string | null;
}

export interface PhoneFolder {
  uri: string;
  name: string;
  /** Copied into the app (the original may be gone); the original's address. */
  copiedFrom?: string;
  scanned?: string;
  /** Chosen and read for the first time: the Library asks once (Add, Review or Review Later). */
  ask?: boolean;
}

export interface PhoneStats {
  days: Record<string, { s: number; p: number; t: Record<string, [number, number]>; a?: number }>;
  hours: number[][];
  tracks: Record<string, { s: number; p: number; f: number; k: number; last: string | null }>;
}

export interface PhoneDoc {
  nextId: number;
  folders: PhoneFolder[];
  tracks: PhoneTrack[];
  playlists: PlaylistDetail[];
  pins: Pin[];
  fx: unknown;
  stats: PhoneStats;
  seen: string[];
  /** Uploaded phone files: server track_id -> the phone track it came from, as it was then. */
  links?: Record<string, { phone: string; size: number; updated_at: string }>;
  /** Deleted tracks, their files in the Music Folder's .trash for 30 days (trash.ts). */
  trash?: PhoneTrashed[];
}

const empty = (): PhoneDoc => ({
  nextId: 1, folders: [], tracks: [], playlists: [], pins: [], fx: null, seen: [],
  stats: { days: {}, hours: Array.from({ length: 7 }, () => Array<number>(24).fill(0)), tracks: {} },
});

let doc: PhoneDoc | null = null;
let loading: Promise<PhoneDoc> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function open(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open("ametone-phone", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}

export function phoneDoc(): Promise<PhoneDoc> {
  if (doc) return Promise.resolve(doc);
  loading ??= open().then((db) => new Promise<PhoneDoc>((ok) => {
    const g = db.transaction("kv").objectStore("kv").get("doc");
    g.onsuccess = () => ok((doc = { ...empty(), ...((g.result as PhoneDoc | undefined) ?? {}) }));
    g.onerror = () => ok((doc = empty()));
  }));
  return loading;
}

/** Put a whole document in place (a backup being restored) and write it at once. */
export async function replaceDoc(next: PhoneDoc) {
  await phoneDoc();
  doc = { ...empty(), ...next };
  clearTimeout(timer);
  const db = await open();
  await new Promise<void>((ok, bad) => {
    const tx = db.transaction("kv", "readwrite");
    tx.objectStore("kv").put(doc, "doc");
    tx.oncomplete = () => ok();
    tx.onerror = () => bad(tx.error);
  });
  return doc;
}

/** The document as loaded (null before the first phoneDoc()). For synchronous readers such as media addresses. */
export const loadedDoc = () => doc;

/** Write the document back soon (changes come in bursts: a scan, a drag). */
export function saveSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!doc) return;
    const snapshot = doc;
    void open().then((db) => db.transaction("kv", "readwrite").objectStore("kv").put(snapshot, "doc"));
  }, 300);
}
