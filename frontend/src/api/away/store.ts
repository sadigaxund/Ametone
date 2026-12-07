// The server's lists as last seen, and the changes waiting for it (docs/plan.md 9b, "Server away"): one IndexedDB
// database per app, keyed by server address and sign-in so two servers or accounts never mix.
import { serverHome, serverLink } from "../server";

export interface Op {
  n?: number;
  method: string;
  path: string;
  body?: unknown;
  /** For a track: its track_id. Numeric ids change when the server restarts (its index is rebuilt), so the path's id
   *  is looked up again from this when the change is sent. */
  tid?: string;
  /** For a playlist: its name, for the notice if it was deleted on the server meanwhile. */
  label?: string;
}

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((ok, bad) => {
    const r = indexedDB.open("ametone-away", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("snap");
      r.result.createObjectStore("queue", { keyPath: "n", autoIncrement: true });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
  return dbp;
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

// Under the server's first address, so its other addresses share what was remembered (docs/plan.md 17.6).
const scope = () => `${serverHome()}|${hash(serverLink().token)}|`;

function req<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then((d) => new Promise<T>((ok, bad) => {
    const r = fn(d.transaction(store, mode).objectStore(store));
    r.onsuccess = () => ok(r.result as T);
    r.onerror = () => bad(r.error);
  }));
}

// Kept in memory too: while away every list reads from here.
const mem = new Map<string, { text: string; at: string }>();

export async function remember(path: string, text: string, at = new Date().toISOString()) {
  const v = { text, at };
  mem.set(scope() + path, v);
  await req("snap", "readwrite", (s) => s.put(v, scope() + path)).catch(() => {});
}

export async function recall(path: string): Promise<{ text: string; at: string } | undefined> {
  const k = scope() + path;
  if (mem.has(k)) return mem.get(k);
  const v = await req<{ text: string; at: string } | undefined>("snap", "readonly", (s) => s.get(k)).catch(() => undefined);
  if (v) mem.set(k, v);
  return v;
}

/** Change a remembered answer in place (a change made while away shows at once). */
export async function amend<T>(path: string, fn: (v: T) => T | undefined) {
  const v = await recall(path);
  if (!v) return;
  const next = fn(JSON.parse(v.text) as T);
  if (next !== undefined) await remember(path, JSON.stringify(next), v.at);
}

export const enqueue = (op: Op) => req<number>("queue", "readwrite", (s) => s.add({ ...op, scope: scope() }));
export const dequeue = (n: number) => req("queue", "readwrite", (s) => s.delete(n));
export const replaceOp = (op: Op) => req("queue", "readwrite", (s) => s.put({ ...op, scope: scope() }));

export async function queued(): Promise<Op[]> {
  const all = await req<(Op & { scope: string })[]>("queue", "readonly", (s) => s.getAll()).catch(() => []);
  return all.filter((o) => o.scope === scope());
}
