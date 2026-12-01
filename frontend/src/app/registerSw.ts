import { startOffline } from "@/features/offline/sync";

/**
 * Registers `/sw.js` at root scope (browsers only allow this on HTTPS or localhost; elsewhere `serviceWorker`
 * is absent and this is a silent no-op), then starts the offline engine, which decides what this device keeps
 * and downloads it in the background without competing with playback.
 */
export function registerServiceWorker() {
  // No service worker in `vite dev` (it would sit between the dev server and the module graph), or where the browser
  // has none: downloads for offline still run (the engine does not need it); only playing them offline does.
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    startOffline();
    return;
  }
  void (async () => {
    try {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      startOffline();
    } catch {
      startOffline(); // registration refused: keep downloading, stored copies play once a worker is allowed
    }
  })();
}
