// The music analysis of a track kept on this device (docs/plan.md 32, spec BDP-): the backdrop and the logo need it,
// and without the server it cannot be fetched. So each stored audio copy gets its analysis (the envelope JSON, tens of
// KB, with the 48-point spectrum) in IndexedDB, by track and by `updated_at` like the audio; it goes when the copy goes.
import type { LibraryItem } from "@/api";
import { serverFetch } from "@/api/server";
import { trackKey } from "@/features/library/filter";

interface Row {
  v: string;
  json: string;
}

const NAME = "ametone-offline-analysis";
let opened: Promise<IDBDatabase> | null = null;

const db = () =>
  (opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("a");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = (await db()).transaction("a", mode).objectStore("a");
  return new Promise<T>((resolve, reject) => {
    const r = fn(s);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** The stored analysis (the envelope's JSON text) of this track version, if this device has it. */
export async function storedAnalysis(item: Pick<LibraryItem, "track_id" | "youtube_id" | "updated_at">): Promise<string | null> {
  try {
    const row = (await run<Row | undefined>("readonly", (s) => s.get(trackKey(item)))) as Row | undefined;
    return row && row.v === (item.updated_at || "") ? row.json : null;
  } catch {
    return null;
  }
}

const busy = new Set<string>();

/** Fetch and keep the analysis of a track whose audio copy is complete (nothing when it is already kept). */
export async function keepAnalysis(item: LibraryItem): Promise<void> {
  const key = trackKey(item);
  if (busy.has(key) || (await storedAnalysis(item))) return;
  busy.add(key);
  try {
    const r = await serverFetch(`/library/${item.id}/envelope?v=${encodeURIComponent(item.updated_at || "")}&spectrum=1`);
    if (!r.ok) return;
    const json = await r.text();
    await run("readwrite", (s) => s.put({ v: item.updated_at || "", json } satisfies Row, key));
  } catch {
    /* the server is away or cannot analyse: the next sync tries again */
  } finally {
    busy.delete(key);
  }
}

/** After a sync: every complete copy has its analysis, and an analysis without its copy is deleted. */
export async function reconcileAnalyses(items: LibraryItem[]): Promise<void> {
  try {
    const keys = new Set(items.map(trackKey));
    for (const k of (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[]) {
      if (!keys.has(k)) await run("readwrite", (s) => s.delete(k));
    }
    for (const it of items) await keepAnalysis(it);
  } catch {
    /* storage refused: the backdrop stays on what the server gives */
  }
}

export async function clearAnalyses(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* nothing stored */
  }
}
