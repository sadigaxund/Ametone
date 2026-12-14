// The server's lists as last seen, and the changes waiting for it (docs/plan.md 9b, "Server away"): one IndexedDB
// database per app. The lists are kept per server address and sign-in, the changes per server and account (who.ts), so
// two servers or accounts never mix and signing in again finds what still waits.
import { serverHome, serverLink } from "../server";

export interface Op {
  n?: number;
  /** Its own id: the server takes it once, however often it is sent. */
  id?: string;
  /** When it was made (UTC). Missing on one kept by an app from before. */
  at?: string;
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

// Kept in memory too: while away every list reads from here. A list changed in place keeps its parsed form and is
// written as text once, a moment later: turning a large library into text on every heart held a phone for a tenth of a
// second.
interface Snap { text: string | null; data?: unknown; at: string }
const mem = new Map<string, Snap>();
const textOf = (v: Snap) => (v.text ??= JSON.stringify(v.data));
const store = (k: string, v: Snap) => req("snap", "readwrite", (s) => s.put({ text: textOf(v), at: v.at }, k)).catch(() => {});
const soon = new Map<string, ReturnType<typeof setTimeout>>();

async function kept(k: string): Promise<Snap | undefined> {
  const had = mem.get(k);
  if (had) return had;
  const v = await req<{ text: string; at: string } | undefined>("snap", "readonly", (s) => s.get(k)).catch(() => undefined);
  if (v && !mem.has(k)) mem.set(k, v);
  return mem.get(k);
}

export async function remember(path: string, text: string, at = new Date().toISOString()) {
  const k = scope() + path, v = { text, at };
  mem.set(k, v);
  clearTimeout(soon.get(k));
  soon.delete(k);
  await store(k, v);
}

export async function recall(path: string): Promise<{ text: string; at: string } | undefined> {
  const v = await kept(scope() + path);
  return v && { text: textOf(v), at: v.at };
}

/** A remembered answer, parsed. Not to be changed in place (use `amend`). */
export async function recallData<T>(path: string): Promise<T | undefined> {
  const v = await kept(scope() + path);
  return v && ((v.data ??= JSON.parse(v.text!)) as T);
}

/** Change a remembered answer (a change made here shows at once). */
export async function amend<T>(path: string, fn: (v: T) => T | undefined) {
  const k = scope() + path, was = await recallData<T>(path);
  const next = was === undefined ? undefined : fn(was);
  if (next === undefined) return;
  const v: Snap = { text: null, data: next, at: mem.get(k)!.at };
  mem.set(k, v);
  clearTimeout(soon.get(k));
  soon.set(k, setTimeout(() => {
    soon.delete(k);
    void store(k, mem.get(k)!);
  }, 400));
}
if (typeof window !== "undefined") window.addEventListener("pagehide", () => soon.forEach((t, k) => { clearTimeout(t); soon.delete(k); void store(k, mem.get(k)!); }));

type Kept = Op & { scope: string };
const all = () => req<Kept[]>("queue", "readonly", (s) => s.getAll()).catch((): Kept[] => []);

export const enqueue = (who: string, op: Op) => req<number>("queue", "readwrite", (s) => s.add({ ...op, scope: who }));
export const dequeue = (n: number) => req("queue", "readwrite", (s) => s.delete(n));
/** The changes waiting for this server and account, in the order they were made. */
export const queued = async (who: string): Promise<Op[]> => (await all()).filter((o) => o.scope === who);

/** How many changes wait for this server, from any account of it on this device. */
export const waitingFor = async (serverId: string) => (await all()).filter((o) => o.scope.startsWith(`id:${serverId}|`)).length;

/** Forget the lists remembered from a server (Change Server). What waits for it stays in the queue. */
export async function forgetServer(addresses: string[]) {
  const its = (k: string) => addresses.some((a) => k.startsWith(`${a}|`));
  soon.forEach((t, k) => { if (its(k)) { clearTimeout(t); soon.delete(k); } });
  for (const k of [...mem.keys()]) if (its(k)) mem.delete(k);
  const keys = await req<IDBValidKey[]>("snap", "readonly", (s) => s.getAllKeys()).catch((): IDBValidKey[] => []);
  for (const k of keys) if (its(String(k))) await req("snap", "readwrite", (s) => s.delete(k)).catch(() => {});
}

/**
 * Changes kept by an app from before 2026-12-14, under an address and a sign-in of then: they are this account's when
 * the config remembered beside them names the same server and account (`same`).
 */
export async function adopt(who: string, same: (config: string) => boolean) {
  const old = (await all()).filter((o) => !o.scope.startsWith("id:"));
  const mine = new Map<string, boolean>();
  for (const o of old) {
    if (!mine.has(o.scope)) {
      const c = await req<{ text: string } | undefined>("snap", "readonly", (s) => s.get(`${o.scope}/config`)).catch(() => undefined);
      mine.set(o.scope, !!c && same(c.text));
    }
    if (!mine.get(o.scope)) continue;
    const at = (o.body as { at?: string } | undefined)?.at;
    await req("queue", "readwrite", (s) => s.put({ ...o, id: o.id ?? newId(), at: o.at ?? at, scope: who }));
  }
}

/** An id of its own (a page on plain http has no crypto.randomUUID). */
export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
