import { startOffline } from "@/features/offline/sync";

/** Registers `/sw.js` (HTTPS or localhost only, else nothing), then starts the offline engine. */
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
