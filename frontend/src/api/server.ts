import { phoneFetch, phoneSide, phoneSideFetch } from "./local";
import { phoneMedia } from "./local/media";
import { remoteFetch } from "./away";
import { extraHeadersFor } from "./extraHeaders";
/**
 * Which server this page talks to, and how it proves who is signed in.
 *
 * A page served by the server itself (the browser, the installed web app, the desktop app) uses its own origin and
 * the sign-in cookie: base "", no token. An app whose page is bundled on the device (the Android app) sets a link:
 * the server's address, a session token sent as `Authorization: Bearer`, and a media key for URLs that cannot carry
 * headers (<audio>, <img>, EventSource), sent as `?key=` (the server accepts it only on audio, covers and the playback
 * stream). The link is set by the app (`window.__AMETONE_SERVER__` before the page starts, or `setServerLink`).
 */
export interface ServerLink {
  /** The server's address, e.g. "https://music.example.com" (no trailing slash); "" for the page's own origin. */
  base: string;
  token: string;
  mediaKey: string;
  /** Every address of this server, in the order to try them (home first, say, then the public one); `base` is the one
   *  in use (docs/plan.md 17.6). A new server (another sign-in) starts the list over. */
  addresses: string[];
  /** The server's id from /config (`server_id`): an address is used only when it answers with the same. */
  serverId: string;
  /** A server without a library (`/config` library mode "none"), used for Import only: the phone keeps its own
   *  library and every other call is answered by the phone (docs/plan.md, processing-only server, 2026-12-08). */
  processing?: boolean;
}

/** The Android app without a server: the phone's own library (api/local/) answers instead (docs/plan.md phase 9). */
export const PHONE = "phone:";

const KEY = "ametone.server";
const NONE: ServerLink = { base: "", token: "", mediaKey: "", addresses: [], serverId: "" };
const trim = (u: string) => (u || "").replace(/\/+$/, "");

function read(): ServerLink {
  const fromShell = (globalThis as { __AMETONE_SERVER__?: Partial<ServerLink> }).__AMETONE_SERVER__;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<ServerLink> | null;
    const l = { ...NONE, ...(saved ?? {}), ...(fromShell ?? {}) };
    const base = trim(l.base);
    const addresses = (Array.isArray(l.addresses) ? l.addresses.map(trim) : []).filter(Boolean);
    // Saved before there was a list: the one address is the list.
    if (base && base !== PHONE && !addresses.includes(base)) addresses.unshift(base);
    return { base, token: l.token || "", mediaKey: l.mediaKey || "", addresses, serverId: l.serverId || "", processing: !!l.processing && base !== PHONE };
  } catch {
    return { ...NONE, ...(fromShell ?? {}) };
  }
}

let link: ServerLink = typeof window === "undefined" ? NONE : read();

export const serverLink = () => link;

export function setServerLink(next: Partial<ServerLink>) {
  const base = trim(next.base ?? link.base);
  // An address outside the list is another server (a new sign-in): the list starts over with it. The phone's own
  // library keeps the list, so going back to the same server finds its addresses again.
  const known = base === PHONE || link.addresses.includes(base);
  const addresses = next.addresses ?? (known ? link.addresses : base ? [base] : []);
  const serverId = next.serverId ?? (known ? link.serverId : "");
  const processing = base !== PHONE && (next.processing ?? (known ? link.processing : false));
  link = { ...link, ...next, base, addresses: addresses.map(trim), serverId, processing };
  try {
    localStorage.setItem(KEY, JSON.stringify(link));
  } catch {
    /* storage refused: this session only */
  }
}

/** The library is the phone's own: no server, or a processing-only server (which answers Import's calls only). */
export const isPhoneLibrary = () => link.base === PHONE || !!link.processing;

/** Connected to a processing-only server (a server without a library). */
export const isProcessing = () => link.base !== PHONE && !!link.processing;

// Import's calls, answered by a processing-only server: sources, the preview, saving (the server renders, the app
// keeps the file), uploads, Looks and EQ profiles, plugins, its settings and sign-in. Everything else is the phone's.
const PROCESSOR = /^\/(search|source-search|source-items|yt-search|info|cache-status|silence-info|preview|preview-cache|save(?!\/)|progress|download-file|upload(?!s)|uploads|fx-presets|plugins|settings|auth|users)(\/|\?|$)/;

/** This call is answered by the phone's own library (api/local/), not by a server. */
export const phoneAnswers = (path: string) => link.base === PHONE || (!!link.processing && !PROCESSOR.test(path));

/** The server's identity on this device: its first address (lists remembered for away mode are kept under it, so
 *  switching between its addresses keeps them). */
export const serverHome = () => link.addresses[0] || link.base;

/** `url` on the address in use, when it points at another address of this server (a track loaded before a switch). */
export function rebase(url: string): string {
  for (const a of link.addresses) if (a !== link.base && url.startsWith(a + "/")) return link.base + url.slice(a.length);
  return url;
}

/** A server path as a full URL for fetch (base + path). */
export const apiUrl = (path: string) => (/^https?:\/\//.test(path) ? path : link.base + path);

/** A media URL (<audio>, <img>, EventSource): the base, plus the media key when this page signs in with a token. */
export function mediaUrl(path: string) {
  if (phoneAnswers(path)) return phoneMedia(path);
  const side = phoneSide(path); // a phone track shown beside the server's library (docs/plan.md 9c)
  if (side) return phoneMedia(side);
  const url = apiUrl(path);
  return link.mediaKey ? `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(link.mediaKey)}` : url;
}

/** The sign-in token, and this address's extra headers (api/extraHeaders.ts) for a page that talks to another address. */
export const authHeaders = (): Record<string, string> => ({
  ...(link.base && link.base !== PHONE ? extraHeadersFor(link.base) : {}),
  ...(link.token ? { Authorization: `Bearer ${link.token}` } : {}),
});

/** fetch() against the server, with the token when there is one. */
export function serverFetch(path: string, init: RequestInit = {}) {
  if (phoneAnswers(path)) return phoneFetch(init.method ?? "GET", path, typeof init.body === "string" ? JSON.parse(init.body) : undefined);
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
  const side = phoneSide(path);
  if (side) return phoneSideFetch(init.method ?? "GET", side, body);
  // A listen to a phone track while on a server counts in the phone's own stats (docs/plan.md 9c).
  if (path === "/stats/listen" && String((body as { track_id?: unknown } | undefined)?.track_id ?? "").startsWith("ph")) return phoneFetch("POST", path, body);
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  return remoteFetch(init.method ?? "GET", path, init, () => fetch(apiUrl(path), { ...init, headers }));
}

/** A small JSON report that must outlive the page (stats): a beacon on the page's own server, else a keepalive fetch. */
export function sendReport(path: string, body: unknown, beacon = false) {
  const json = JSON.stringify(body);
  if (beacon && !link.base && !link.token && navigator.sendBeacon?.(path, new Blob([json], { type: "application/json" }))) return;
  void serverFetch(path, { method: "POST", body: json, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
}

/** Fired when the server answers 401: the app shows the sign-in screen. */
export const SIGNED_OUT_EVENT = "ametone:signed-out";

/**
 * `url` with `param` ("name=value") added to its query, or unchanged where a query would break it: a data: URL (the
 * text would join its image data) and a file on this phone (Capacitor's file paths have no query; "&x=1" became part
 * of the file name, 2026-12-06).
 */
export function withParam(url: string, param: string): string {
  if (url.startsWith("data:") || url.startsWith("blob:") || url.includes("/_capacitor_")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${param}`;
}
