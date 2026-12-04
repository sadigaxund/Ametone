/**
 * The app build (`VITE_APP=1 npm run build`): the page bundled into a native app (the Android app, a separate private
 * repo; docs/next-round-design.md). It talks to a server by address (api/server.ts), keeps no service worker, and
 * shows no plugin sources: Import there is files only (store rule; the store app is not a downloader).
 */
export const APP_BUILD = !!import.meta.env.VITE_APP;

/**
 * The web client build (`npm run build:client`, docs/plan.md phase 12): the full web app (link import, effects,
 * offline copies) served by any static host apart from its server. Like the app it asks for the server's address
 * on its sign-in page and signs in by token (no cookie across addresses), with the media key on audio and covers.
 */
export const CLIENT_BUILD = !!import.meta.env.VITE_CLIENT;

/** The page talks to a server at another address (the app or the web client). */
export const REMOTE_PAGE = APP_BUILD || CLIENT_BUILD;

if (REMOTE_PAGE) (globalThis as { __AMETONE_APP__?: boolean }).__AMETONE_APP__ = true;
