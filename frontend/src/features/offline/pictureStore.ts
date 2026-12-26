// The pictures of the tracks kept offline, in IndexedDB, once per picture: a large one for the player and the lists' small
// one, so both show without the server. They go when no kept track uses them.
import { create } from "zustand";
import { trackCoverUrl, trackPicture, type LibraryItem } from "@/api";
import { idbStore } from "@/util/idb";
import { trackKey } from "@/util/trackKey";

const SIZE = 600; // px: large enough for the player, small enough to keep beside every track
const LIST_SIZE = 96; // px, as the lists ask for it
const run = idbStore("ametone-offline-pictures", "p");

export const pictureKey = (t: LibraryItem) => t.cover_hash || `${trackKey(t)}@${t.updated_at || ""}`;
/** The small picture of a key is stored under this name. */
const small = (key: string) => `s:${key}`;

export async function storedPicture(t: LibraryItem): Promise<Blob | null> {
  try {
    const b = (await run<Blob | "" | undefined>("readonly", (s) => s.get(pictureKey(t)))) as Blob | "" | undefined;
    return b || null;
  } catch {
    return null;
  }
}

/** The small pictures on this device as addresses, by key, and which large ones are here. */
const usePictures = create<{ urls: Record<string, string>; large: Record<string, true> }>(() => ({ urls: {}, large: {} }));
/** What each stored picture takes, by its name in the store ("" = a track without one: 0). */
const bytes = new Map<string, number>();
/** A list's picture of a track: this device's own copy, else the server's. */
export const useListCover = (t: LibraryItem) => usePictures((s) => s.urls[pictureKey(t)]) ?? trackPicture(t, LIST_SIZE);
export const listCover = (t: LibraryItem) => usePictures.getState().urls[pictureKey(t)] ?? trackPicture(t, LIST_SIZE);
/** Is the player's picture of this track on this device? Turns true when it arrives. */
export const useLargeHere = (t: LibraryItem) => usePictures((s) => !!s.large[pictureKey(t)]);

/** Pictures by their name in the store: read at the start, or just stored. */
function add(found: Map<string, Blob | "">) {
  if (!found.size) return;
  const { urls, large } = usePictures.getState(), nextUrls = { ...urls }, nextLarge = { ...large };
  for (const [name, b] of found) {
    bytes.set(name, b ? b.size : 0);
    if (!b) continue;
    if (!name.startsWith("s:")) nextLarge[name] = true;
    else nextUrls[name.slice(2)] ??= URL.createObjectURL(b);
  }
  usePictures.setState({ urls: nextUrls, large: nextLarge });
}

function drop(names: string[]) {
  if (!names.length) return;
  const { urls, large } = usePictures.getState(), nextUrls = { ...urls }, nextLarge = { ...large }, gone: string[] = [];
  for (const name of names) {
    bytes.delete(name);
    if (!name.startsWith("s:")) { delete nextLarge[name]; continue; }
    const url = nextUrls[name.slice(2)];
    if (url) gone.push(url);
    delete nextUrls[name.slice(2)];
  }
  usePictures.setState({ urls: nextUrls, large: nextLarge });
  gone.forEach((u) => URL.revokeObjectURL(u));
}

let loading: Promise<void> | null = null;
/** The pictures stored earlier, read once per start, also without the server. */
export const loadPictures = () => (loading ??= (async () => {
  try {
    const keys = (await run<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[];
    const blobs = (await run<unknown[]>("readonly", (s) => s.getAll())) as (Blob | "")[];
    add(new Map(keys.map((k, i) => [k, blobs[i] ?? ""])));
  } catch {
    /* storage refused: the server's */
  }
})());

let running = false;

/** After a sync: every complete copy has its pictures ("" marks a track without one), and unused pictures go. One the
 *  server cannot give is left out and asked for again at the next sync. False when the server did not answer. */
export async function reconcilePictures(items: LibraryItem[]): Promise<boolean> {
  if (running) return true;
  running = true;
  await loadPictures();
  const found = new Map<string, Blob | "">();
  let there = true;
  try {
    const want = new Map(items.flatMap((t) => [[pictureKey(t), [t, SIZE]], [small(pictureKey(t)), [t, LIST_SIZE]]] as [string, [LibraryItem, number]][]));
    const unused = [...bytes.keys()].filter((k) => !want.has(k));
    for (const k of unused) await run("readwrite", (s) => s.delete(k));
    drop(unused);
    for (const [k, [t, size]] of want) {
      if (bytes.has(k)) continue;
      // no-store: an <img> answer cached without CORS headers fails a fetch from another address (the app).
      const r = await fetch(trackCoverUrl(t, size), { cache: "no-store" }).catch(() => null);
      if (!r) { there = false; break; }
      if (!r.ok && r.status !== 404) continue;
      const b = r.ok ? await r.blob() : "";
      await run("readwrite", (s) => s.put(b, k));
      found.set(k, b);
      if (b && size === SIZE) add(new Map([[k, b]])); // the open player shows it at once
    }
  } catch {
    /* storage refused, or cut off half way: the next sync tries again */
  } finally {
    add(found);
    running = false;
  }
  return there;
}

/** What the pictures take: those of kept tracks, and those only automatic copies use. */
export function pictureBytes(kept: LibraryItem[]): { kept: number; auto: number } {
  const sum = { kept: 0, auto: 0 };
  const mine = new Set(kept.map(pictureKey));
  for (const [name, n] of bytes) sum[mine.has(name.replace(/^s:/, "")) ? "kept" : "auto"] += n;
  return sum;
}

export async function clearPictures(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* nothing stored */
  }
  drop([...bytes.keys()]);
}
