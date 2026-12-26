// The whole pictures behind the adjusted covers of the phone's own tracks (LIB-77), beside its library document.
import type { Whole } from "../pictures";

const db = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("ametone-whole-pictures", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

async function run<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((ok, no) => {
      const r = what(d.transaction("kv", mode).objectStore("kv"));
      r.onsuccess = () => ok(r.result as T);
      r.onerror = () => no(r.error);
    });
  } finally {
    d.close();
  }
}

/** One key for a track in the phone's library and beside a server (there its id is negative). */
const key = (id: number) => Math.abs(id);
export const readWhole = async (id: number) => (await run<Whole | undefined>("readonly", (s) => s.get(key(id)))) ?? null;
export const writeWhole = (id: number, w: Whole) => run("readwrite", (s) => s.put(w, key(id)));
export const dropWhole = (id: number) => run("readwrite", (s) => s.delete(key(id)));
