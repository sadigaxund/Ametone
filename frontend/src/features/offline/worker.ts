/**
 * Download worker for offline tracks. Runs off the main thread and writes with OPFS sync access handles
 * (in place, no copy per chunk). Each job is fetched in 1 MB Range requests and resumes from what is already
 * on disk, so a closed tab or a killed worker loses at most one chunk. While the page says `hold`
 * (a track is loading or just started), the current request is aborted and nothing is fetched:
 * playback always gets the whole link.
 */
import { OFFLINE_DIR } from "./names";

export interface Job {
  base: string;
  url: string;
  quality: "original" | "compact";
}
export type ToWorker = { type: "queue"; jobs: Job[] } | { type: "hold"; on: boolean };
export type FromWorker =
  | { type: "progress"; base: string; have: number; size: number }
  | { type: "done"; base: string; size: number }
  | { type: "error"; base: string; message: string }
  | { type: "idle" };

/** The worker-only OPFS handle (not in the DOM lib this project compiles with). */
interface SyncHandle {
  getSize(): number;
  truncate(size: number): void;
  write(buf: Uint8Array, opts: { at: number }): number;
  flush(): void;
  close(): void;
}
const openSync = (fh: FileSystemFileHandle) =>
  (fh as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle();

const CHUNK = 1 << 20;
const post = (m: FromWorker) => (self as unknown as Worker).postMessage(m);

let queue: Job[] = [];
let hold = false;
let running = false;
let abort: AbortController | null = null;
let wake: (() => void) | null = null;

const sleep = (ms: number) => new Promise<void>((r) => {
  wake = r;
  setTimeout(r, ms);
});

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === "queue") {
    const current = queue[0]?.base;
    queue = m.jobs;
    if (current && queue[0]?.base !== current) abort?.abort(); // the job in flight is no longer first
  } else {
    hold = m.on;
    if (hold) abort?.abort();
  }
  wake?.();
  if (!running) void run();
};

async function dir() {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(OFFLINE_DIR, { create: true });
}

async function run() {
  running = true;
  try {
    while (queue.length) {
      if (hold) {
        await sleep(1000);
        continue;
      }
      const job = queue[0]!;
      try {
        if (await fetchJob(job)) queue = queue.filter((j) => j.base !== job.base);
      } catch (err) {
        if ((err as Error).name === "AbortError") continue;
        post({ type: "error", base: job.base, message: String((err as Error).message || err) });
        queue = [...queue.filter((j) => j.base !== job.base), job]; // try the others first
        await sleep(15000);
      }
    }
    post({ type: "idle" });
  } finally {
    running = false;
  }
}

/** Fetch one chunk (or finish the file). True when the file is complete. */
async function fetchJob(job: Job): Promise<boolean> {
  const d = await dir();
  const fh = await d.getFileHandle(job.base, { create: true });
  const ah = await openSync(fh);
  try {
    const have = ah.getSize();
    abort = new AbortController();
    // A copy is named by its audio version, which a tag edit keeps while the server re-tags the file: resume only on
    // the same file (If-Range with its ETag); a changed file answers whole (200) and the copy starts over.
    const etag = have > 0 ? await readEtag(d, job.base) : "";
    // no-store: the player's own request for this address may be cached without CORS headers (an <audio> request
    // carries no Origin), which a fetch from another address (the Android app) then fails on.
    const res = await fetch(job.url, { headers: { Range: `bytes=${have}-${have + CHUNK - 1}`, ...(etag ? { "If-Range": etag } : {}) }, signal: abort.signal, cache: "no-store" });
    if (res.status === 416) return finish(d, job, ah, have, res);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // The server answers with the original until the Compact copy is made: wait for it instead of storing the wrong file.
    if (job.quality === "compact" && res.headers.get("x-ametone-quality") !== "compact") throw new Error("Compact copy not ready yet");
    const buf = new Uint8Array(await res.arrayBuffer());
    if (have === 0 || res.status === 200) await writeEtag(d, job.base, res.headers.get("etag") || "");
    // A server older than 2026-12-06 does not show Content-Range to another address (the app): a short chunk is the end.
    const range = Number(/\/(\d+)$/.exec(res.headers.get("content-range") || "")?.[1]);
    const total = res.status === 206 ? (range || (buf.length < CHUNK ? have + buf.length : Infinity)) : buf.length;
    if (res.status === 200) ah.truncate(0);
    ah.write(buf, { at: res.status === 200 ? 0 : have });
    ah.flush();
    const now = ah.getSize();
    post({ type: "progress", base: job.base, have: now, size: Number.isFinite(total) ? total : 0 });
    if (now >= total) return finish(d, job, ah, total, res);
    return false;
  } finally {
    abort = null;
    ah.close();
  }
}

async function finish(d: FileSystemDirectoryHandle, job: Job, ah: SyncHandle, size: number, res: Response) {
  ah.flush();
  const type = (res.headers.get("content-type") || "audio/mpeg").split(";")[0];
  const ok = await openSync(await d.getFileHandle(`${job.base}.ok`, { create: true }));
  try {
    const bytes = new TextEncoder().encode(JSON.stringify({ type, size }));
    ok.truncate(0);
    ok.write(bytes, { at: 0 });
    ok.flush();
  } finally {
    ok.close();
  }
  post({ type: "done", base: job.base, size });
  return true;
}

async function readEtag(d: FileSystemDirectoryHandle, base: string): Promise<string> {
  try {
    return (await (await (await d.getFileHandle(`${base}.etag`)).getFile()).text()).trim();
  } catch {
    return "";
  }
}

async function writeEtag(d: FileSystemDirectoryHandle, base: string, etag: string) {
  if (!etag) return;
  const h = await openSync(await d.getFileHandle(`${base}.etag`, { create: true }));
  try {
    const b = new TextEncoder().encode(etag);
    h.truncate(0);
    h.write(b, { at: 0 });
    h.flush();
  } finally {
    h.close();
  }
}
