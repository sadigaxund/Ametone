// The pictures of the tracks kept offline, in IndexedDB, once per picture: a large one for the player and the lists' small
// one, so both show without the server. They go when no kept track uses them.
import { create } from "zustand";
import { trackCoverUrl, type LibraryItem } from "@/api";

const NAME = "ametone-offline-pictures";
const SIZE = 600; // px: large enough for the player, small enough to keep beside every track
const LIST_SIZE = 96; // px, as the lists ask for it
/** The small picture of a key is stored under this name. */
const small = (key: string) => `s:${key}`;
let opened: Promise<IDBDatabase> | null = null;

const db = () =>
  (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("p");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = (await db()).transaction("p", mode).objectStore("p");
  return new Promise<T>((resolve, reject) => {
    const r = fn(s);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

const keyOf = (t: LibraryItem) => t.cover_hash || `${t.track_id || t.youtube_id}@${t.updated_at || ""}`;

export async function storedPicture(t: LibraryItem): Promise<Blob | null> {
  try {
    const b = (await run<Blob | "" | undefined>("readonly", (s) => s.get(keyOf(t)))) as Blob | "" | undefined;
    return b || null;
  } catch {
    return null;
  }
}

/** The small pictures on this device as addresses, by key: read once per start. */
const useSmall = create<{ urls: Record<string, string> }>(() => ({ urls: {} }));
/** A list's picture of a track: this device's own copy, else the server's. */
export const useListCover = (t: LibraryItem) => useSmall((s) => s.urls[keyOf(t)]) ?? trackCoverUrl(t, LIST_SIZE);
export const listCover = (t: LibraryItem) => useSmall.getState().urls[keyOf(t)] ?? trackCoverUrl(t, LIST_SIZE);

const setSmall = (found: Record<string, Blob>) => {
  if (Object.keys(found).length) useSmall.setState((s) => ({ urls: { ...s.urls, ...Object.fromEntries(Object.entries(found).map(([k, b]) => [k, URL.createObjectURL(b)])) } }));
};

let loaded = false;
/** The small pictures stored earlier, at the start and without the server. */
export async function loadListCovers(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const range = IDBKeyRange.bound("s:", "s:\uffff");
    const keys = (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys(range))) as string[];
    const blobs = (await run<unknown[]>("readonly", (s) => s.getAll(range))) as (Blob | "")[];
    setSmall(Object.fromEntries(keys.flatMap((k, i) => (blobs[i] ? [[k.slice(2), blobs[i]]] : []))));
  } catch {
    /* storage refused: the server's */
  }
}

let running = false;

/** After a sync: every complete copy has its pictures ("" marks a track without one), and unused pictures go. */
export async function reconcilePictures(items: LibraryItem[]): Promise<void> {
  if (running) return;
  running = true;
  const found: Record<string, Blob> = {};
  try {
    const want = new Map(items.flatMap((t) => [[keyOf(t), [t, SIZE]], [small(keyOf(t)), [t, LIST_SIZE]]] as [string, [LibraryItem, number]][]));
    const have = new Set((await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[]);
    for (const k of have) if (!want.has(k)) await run("readwrite", (s) => s.delete(k));
    for (const [k, [t, size]] of want) {
      if (have.has(k)) continue;
      // no-store: an <img> answer cached without CORS headers fails a fetch from another address (the app).
      const r = await fetch(trackCoverUrl(t, size), { cache: "no-store" });
      if (!r.ok && r.status !== 404) return; // the server is away: the next sync goes on
      const b = r.ok ? await r.blob() : "";
      await run("readwrite", (s) => s.put(b, k));
      if (b && size === LIST_SIZE) found[keyOf(t)] = b;
    }
  } catch {
    /* the server is away or storage refused: the next sync tries again */
  } finally {
    setSmall(found);
    running = false;
  }
}

/** What the pictures take: those of kept tracks, and those only automatic copies use. */
export async function pictureBytes(kept: LibraryItem[]): Promise<{ kept: number; auto: number }> {
  const sum = { kept: 0, auto: 0 };
  try {
    const mine = new Set(kept.map(keyOf));
    const keys = (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[];
    const blobs = (await run<unknown[]>("readonly", (s) => s.getAll())) as (Blob | "")[];
    keys.forEach((k, i) => { sum[mine.has(k.replace(/^s:/, "")) ? "kept" : "auto"] += blobs[i] ? (blobs[i] as Blob).size : 0; });
  } catch {
    /* nothing stored */
  }
  return sum;
}

export async function clearPictures(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
    useSmall.setState({ urls: {} });
  } catch {
    /* nothing stored */
  }
}
