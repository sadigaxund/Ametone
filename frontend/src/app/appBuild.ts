/** The app build (`VITE_APP=1 npm run build`): the page bundled into the Android app. It talks to a server by address
 *  (api/server.ts) and has no service worker. */
export const APP_BUILD = !!import.meta.env.VITE_APP;

/** The web client build (`npm run build:client`): the full web app on any static host. Like the app it asks for the server's
 *  address and signs in by token. */
export const CLIENT_BUILD = !!import.meta.env.VITE_CLIENT;

/** The page talks to a server at another address (the app or the web client). */
export const REMOTE_PAGE = APP_BUILD || CLIENT_BUILD;

if (REMOTE_PAGE) (globalThis as { __AMETONE_APP__?: boolean }).__AMETONE_APP__ = true;
