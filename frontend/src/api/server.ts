import { phoneFetch, phoneSide, phoneSideFetch } from "./local";
import { phoneMedia } from "./local/media";
import { remoteFetch } from "./away";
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
}

const KEY = "ametone.server";
const NONE: ServerLink = { base: "", token: "", mediaKey: "" };

function read(): ServerLink {
  const fromShell = (globalThis as { __AMETONE_SERVER__?: Partial<ServerLink> }).__AMETONE_SERVER__;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null") as Partial<ServerLink> | null;
    const l = { ...NONE, ...(saved ?? {}), ...(fromShell ?? {}) };
    return { base: (l.base || "").replace(/\/+$/, ""), token: l.token || "", mediaKey: l.mediaKey || "" };
  } catch {
    return { ...NONE, ...(fromShell ?? {}) };
  }
}

let link: ServerLink = typeof window === "undefined" ? NONE : read();

export const serverLink = () => link;

export function setServerLink(next: Partial<ServerLink>) {
  link = { ...link, ...next, base: (next.base ?? link.base).replace(/\/+$/, "") };
  try {
    localStorage.setItem(KEY, JSON.stringify(link));
  } catch {
    /* storage refused: this session only */
  }
}

/** The Android app without a server: the phone's own library (api/local/) answers instead (docs/plan.md phase 9). */
export const PHONE = "phone:";
export const isPhoneLibrary = () => link.base === PHONE;

/** A server path as a full URL for fetch (base + path). */
export const apiUrl = (path: string) => (/^https?:\/\//.test(path) ? path : link.base + path);

/** A media URL (<audio>, <img>, EventSource): the base, plus the media key when this page signs in with a token. */
export function mediaUrl(path: string) {
  if (isPhoneLibrary()) return phoneMedia(path);
  const side = phoneSide(path); // a phone track shown beside the server's library (docs/plan.md 9c)
  if (side) return phoneMedia(side);
  const url = apiUrl(path);
  return link.mediaKey ? `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(link.mediaKey)}` : url;
}

export const authHeaders = (): Record<string, string> => (link.token ? { Authorization: `Bearer ${link.token}` } : {});

/** fetch() against the server, with the token when there is one. */
export function serverFetch(path: string, init: RequestInit = {}) {
  if (isPhoneLibrary()) return phoneFetch(init.method ?? "GET", path, typeof init.body === "string" ? JSON.parse(init.body) : undefined);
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
