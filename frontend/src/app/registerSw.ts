import { getCachePlan } from "@/api";

/** Cache the service worker keeps played/prefetched tracks in (Settings clears it). */
export const AUDIO_CACHE = "youtify-audio-v1";

/**
 * Registers `/sw.js` at root scope (browsers only allow this on HTTPS or localhost; elsewhere
 * `serviceWorker` is absent and this is a silent no-op), then asks it to prefetch the server's
 * cache plan (favorites / most played / recent).
 */
export function registerServiceWorker() {
  // Skipped in `vite dev`: a worker would sit between the dev server and the module graph.
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void (async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const plan = await getCachePlan(); // non-OK (browser-download mode has no library) throws
      const sw = reg.active ?? navigator.serviceWorker.controller;
      if (sw && plan.tracks?.length) sw.postMessage({ type: "prefetch", urls: plan.tracks.map((t) => t.url) });
    } catch {
      /* http origin or no library: the cache stays off */
    }
  })();
}
