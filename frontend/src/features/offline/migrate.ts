import { fileBase } from "./names";
import { offlineDir } from "./store";

/** The Cache Storage bucket the old service worker filled ("cache on play" and the startup prefetch). */
const OLD_CACHE = "youtify-audio-v1";

/**
 * Move the old worker's cached tracks into the offline folder once, then delete that cache.
 * They arrive as complete files; the next sync keeps the ones the plan wants and removes the rest.
 */
export async function migrateOldCache(): Promise<void> {
  if (typeof caches === "undefined" || !(await caches.has(OLD_CACHE))) return;
  const cache = await caches.open(OLD_CACHE);
  const dir = await offlineDir();
  for (const req of await cache.keys()) {
    const url = new URL(req.url);
    const m = /^\/library\/(\d+)\/audio$/.exec(url.pathname);
    const res = m ? await cache.match(req) : undefined;
    if (!m || !res) continue;
    const base = fileBase(Number(m[1]), url.searchParams.get("v") ?? "", "original");
    try {
      const blob = await res.blob();
      const w = await (await dir.getFileHandle(base, { create: true })).createWritable();
      await w.write(blob);
      await w.close();
      const ok = await (await dir.getFileHandle(`${base}.ok`, { create: true })).createWritable();
      await ok.write(JSON.stringify({ type: res.headers.get("content-type") || "audio/mpeg", size: blob.size }));
      await ok.close();
    } catch {
      /* skip this one; it can be downloaded again */
    }
  }
  await caches.delete(OLD_CACHE);
}
