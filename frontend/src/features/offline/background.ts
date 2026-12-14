// Background Fetch (Chromium): a big batch of new downloads is handed to the browser, which finishes it even with the
// page closed and shows its own progress notification. public/sw.js writes the files (same names as names.ts).
// Everything else (small batches, resumes of partly stored files, other browsers) stays with the page's worker.
import type { Job } from "./worker";

const BG_ID = "ametone-offline";
const MIN_BYTES = 200 * 1024 ** 2;
/** `localStorage["ametone.offline.bgfetch"] = "force"` uses it on any device and batch size (tests). */
const FORCE_KEY = "ametone.offline.bgfetch";

interface BgRecord { request: Request }
interface BgRegistration { matchAll(): Promise<BgRecord[]>; downloaded: number; abort(): Promise<boolean> }
interface BgManager {
  get(id: string): Promise<BgRegistration | undefined>;
  fetch(id: string, requests: string[], opts: { title: string; downloadTotal?: number }): Promise<BgRegistration>;
}

async function manager(): Promise<BgManager | null> {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  return (reg as unknown as { backgroundFetch?: BgManager } | undefined)?.backgroundFetch ?? null;
}

const forced = () => localStorage.getItem(FORCE_KEY) === "force";
/** Phones are where a closed browser stops downloads; desktops keep the page's worker. */
const phone = () => (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile ?? matchMedia("(pointer: coarse)").matches;
const abs = (url: string) => new URL(url, location.origin).href;

/** A batch that moved no bytes for this long (download blocked or paused by the browser) is handed back. */
const STALL_MS = 60_000;
let seen = { downloaded: -1, at: 0 };
/** After a stall, this page session does not try again (the browser would likely hold the next batch too). */
let gaveUp = false;

/** Stop the browser's batch, if one runs. */
export async function stopBatch(): Promise<void> {
  await (await manager())?.get(BG_ID).then((b) => b?.abort()).catch(() => false);
}

/**
 * URLs the browser is downloading for us (the worker must skip them). Starts a new batch when none runs and the new
 * downloads (`fresh`: nothing stored yet) are big enough.
 */
export async function backgroundBatch(fresh: { job: Job; size: number }[]): Promise<Set<string>> {
  const bg = await manager();
  if (!bg) return new Set();
  try {
    // A batch started before the rename runs under the old id (drop with legacyKeys.ts).
    const running = await bg.get(BG_ID);
    if (running) {
      const now = performance.now();
      if (running.downloaded !== seen.downloaded) seen = { downloaded: running.downloaded, at: now };
      else if (now - seen.at > STALL_MS) {
        await running.abort().catch(() => false); // the page's worker takes these over
        seen = { downloaded: -1, at: 0 };
        gaveUp = true;
        return new Set();
      }
      return new Set((await running.matchAll()).map((r) => r.request.url));
    }
    const bytes = fresh.reduce((t, f) => t + f.size, 0);
    if (gaveUp || (!forced() && (!phone() || bytes < MIN_BYTES || fresh.length < 2))) return new Set();
    const urls = fresh.map((f) => abs(f.job.url));
    await bg.fetch(BG_ID, urls, { title: `Downloading ${fresh.length} tracks for offline` });
    seen = { downloaded: 0, at: performance.now() };
    return new Set(urls);
  } catch {
    return new Set(); // refused (no permission, quota): the worker downloads them
  }
}
