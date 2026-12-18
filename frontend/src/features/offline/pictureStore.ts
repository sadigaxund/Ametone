// The picture of each track kept offline, in IndexedDB, once per picture, so the player shows it without the server. It
// goes when no kept track uses it.
import { trackCoverUrl, type LibraryItem } from "@/api";

const NAME = "ametone-offline-pictures";
const SIZE = 600; // px: large enough for the player, small enough to keep beside every track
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

let running = false;

/** After a sync: every complete copy has its picture ("" marks a track without one), and unused pictures go. */
export async function reconcilePictures(items: LibraryItem[]): Promise<void> {
  if (running) return;
  running = true;
  try {
    const want = new Map(items.map((t) => [keyOf(t), t]));
    const have = new Set((await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[]);
    for (const k of have) if (!want.has(k)) await run("readwrite", (s) => s.delete(k));
    for (const [k, t] of want) {
      if (have.has(k)) continue;
      // no-store: an <img> answer cached without CORS headers fails a fetch from another address (the app).
      const r = await fetch(trackCoverUrl(t, SIZE), { cache: "no-store" });
      if (!r.ok && r.status !== 404) return; // the server is away: the next sync goes on
      const b = r.ok ? await r.blob() : "";
      await run("readwrite", (s) => s.put(b, k));
    }
  } catch {
    /* the server is away or storage refused: the next sync tries again */
  } finally {
    running = false;
  }
}

export async function clearPictures(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* nothing stored */
  }
}
