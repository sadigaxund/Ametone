/**
 * The app build (`VITE_APP=1 npm run build`): the page bundled into a native app (the Android app, a separate private
 * repo; docs/next-round-design.md). It talks to a server by address (api/server.ts), keeps no service worker, and
 * shows no plugin sources: Import there is files only (store rule; the store app is not a downloader).
 */
export const APP_BUILD = !!import.meta.env.VITE_APP;

if (APP_BUILD) (globalThis as { __AMETONE_APP__?: boolean }).__AMETONE_APP__ = true;
