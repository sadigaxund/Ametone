// The music analysis of each stored track, in IndexedDB by track and `updated_at`, so logo and backdrop move without the
// server. It goes when the copy goes.
import type { LibraryItem } from "@/api";
import { serverFetch } from "@/api/server";
import { trackKey } from "@/features/library/filter";
import { idbStore } from "@/util/idb";

interface Row {
  v: string;
  json: string;
}

const run = idbStore("ametone-offline-analysis", "a");
/** The version kept of each track, noted when it was seen or stored: a sync asks this, not the stored text. */
const seen = new Map<string, string>();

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
  const v = item.updated_at || "";
  if (busy.has(key) || seen.get(key) === v) return;
  busy.add(key);
  try {
    if (await storedAnalysis(item)) return void seen.set(key, v);
    const r = await serverFetch(`/library/${item.id}/envelope?v=${encodeURIComponent(v)}&spectrum=1`);
    if (!r.ok) return;
    const json = await r.text();
    await run("readwrite", (s) => s.put({ v, json } satisfies Row, key));
    seen.set(key, v);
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
      if (keys.has(k)) continue;
      seen.delete(k);
      await run("readwrite", (s) => s.delete(k));
    }
    for (const it of items) await keepAnalysis(it);
  } catch {
    /* storage refused: the backdrop stays on what the server gives */
  }
}

export async function clearAnalyses(): Promise<void> {
  seen.clear();
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* nothing stored */
  }
}
