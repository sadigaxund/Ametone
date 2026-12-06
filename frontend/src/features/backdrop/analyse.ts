// Music analysis of the phone's own files (docs/plan.md 15.8): the server analyses its tracks; a file in the phone's
// Music Folder is read here once (decoded at 24 kHz, analysed in a worker) and the result kept in this device's
// IndexedDB, so the backdrops move with it too. The app decodes a file a minute at a time (its AmetoneDecode plugin,
// docs/plan.md 17.3), so length does not matter; without that plugin (an older app) the page decodes the whole file
// and long ones are skipped.
import { audioUrl, type LibraryItem } from "@/api";
import { loadedDoc } from "@/api/local/db";
import { isPhoneLibrary } from "@/api/server";
import { linkedFile } from "@/api/local/links";
import type { Analysis } from "./music";
import { SR, type CoreResult } from "./analysisCore";
import type { ToAnalyse } from "./analyseWorker";

const DB = "ametone-analysis";
const STORE = "tracks";

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}

async function stored(key: string): Promise<CoreResult | undefined> {
  const d = await db();
  return new Promise((ok) => {
    const r = d.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => ok(r.result as CoreResult | undefined);
    r.onerror = () => ok(undefined);
  });
}

async function keep(key: string, v: CoreResult) {
  const d = await db();
  d.transaction(STORE, "readwrite").objectStore(STORE).put(v, key);
}

let queue: Promise<unknown> = Promise.resolve(); // one file at a time

/**
 * Longest track analysed on the phone. The whole file is decoded at once, so a long recording (an opera, a mix) took
 * gigabytes and Android killed the app (2026-12-06); those are left still, the backdrop simply does not react.
 */
const MAX_SECONDS = 15 * 60;
const MAX_BYTES = 30e6;

/** Longest track analysed in pieces: the analysis itself grows about 35 MB an hour. */
const MAX_PIECED_SECONDS = 4 * 3600;
const PIECE_SECONDS = 60;

class TooLong extends Error {}

interface Decode {
  open(o: { uri: string; rate: number }): Promise<{ id: number; duration: number }>;
  next(o: { id: number; seconds: number }): Promise<{ pcm: string; done: boolean }>;
  close(o: { id: number }): Promise<void>;
}
const decoder = () => (globalThis as { Capacitor?: { Plugins?: { AmetoneDecode?: Decode } } }).Capacitor?.Plugins?.AmetoneDecode;

/** The phone file behind a track (the phone library's own, or the file a server track was uploaded from). */
function fileOf(track: LibraryItem): string | undefined {
  // Beside a server the phone's tracks carry negative ids (features/library/phoneFolders.ts).
  const id = isPhoneLibrary() ? track.id : -track.id;
  const own = loadedDoc()?.tracks.find((t) => t.id === id);
  return own?.uri ?? linkedFile(track.track_id || track.youtube_id)?.uri;
}

const pcm16 = (b64: string) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Int16Array(bytes.buffer, 0, bytes.length >> 1);
};

/** The file decoded by the app a piece at a time, each piece handed to the worker and dropped. */
async function runPieces(dec: Decode, uri: string): Promise<CoreResult> {
  const { id, duration } = await dec.open({ uri, rate: SR });
  const w = new Worker(new URL("./analyseWorker.ts", import.meta.url), { type: "module" });
  try {
    if (duration > MAX_PIECED_SECONDS) throw new TooLong();
    const result = new Promise<CoreResult>((ok, fail) => {
      w.onmessage = (e: MessageEvent<CoreResult>) => ok(e.data);
      w.onerror = (e) => fail(new Error(e.message));
    });
    for (let done = false, read = 0; !done; ) {
      const r = await dec.next({ id, seconds: PIECE_SECONDS });
      done = r.done;
      const piece = pcm16(r.pcm);
      read += piece.length / SR;
      if (read > MAX_PIECED_SECONDS) throw new TooLong();
      w.postMessage({ piece } satisfies ToAnalyse, [piece.buffer]);
    }
    w.postMessage({ end: true } satisfies ToAnalyse);
    return await result;
  } finally {
    w.terminate();
    void dec.close({ id }).catch(() => {});
  }
}

async function run(track: LibraryItem): Promise<CoreResult> {
  const dec = decoder(), uri = fileOf(track);
  if (dec && uri) {
    try {
      return await runPieces(dec, uri);
    } catch (e) {
      if (e instanceof TooLong) throw e; // else Android could not decode it: the page may
    }
  }
  if ((track.duration || 0) > MAX_SECONDS) throw new TooLong();
  const res = await fetch(audioUrl(track));
  // The size is checked before anything is read (the length may be unknown, the file's size never lies).
  const size = Number(res.headers.get("content-length") || 0);
  if (size > MAX_BYTES) {
    void res.body?.cancel();
    throw new TooLong();
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) throw new TooLong();
  const audio = await new OfflineAudioContext(1, 1, SR).decodeAudioData(buf);
  if (audio.duration > MAX_SECONDS) throw new TooLong();
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i]! += d[i]! / audio.numberOfChannels;
  }
  const w = new Worker(new URL("./analyseWorker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<CoreResult>((ok, fail) => {
      w.onmessage = (e: MessageEvent<CoreResult>) => ok(e.data);
      w.onerror = (e) => fail(new Error(e.message));
      w.postMessage(mono, [mono.buffer]);
    });
  } finally {
    w.terminate();
  }
}

/** The analysis of a phone track: kept from before, or made now (null if the file cannot be read). */
export async function phoneAnalysis(track: LibraryItem): Promise<Analysis | null> {
  const key = `${track.track_id}@${track.updated_at}`;
  try {
    let r = await stored(key);
    if (!r) {
      const p = queue.then(() => run(track));
      queue = p.catch(() => {});
      r = await p;
      void keep(key, r).catch(() => {});
    }
    return { fps: r.fps, levels: r.levels, spec: r.spec, specN: r.specN, hits: r.hits, bpm: r.bpm, phase: r.phase };
  } catch {
    return null;
  }
}
