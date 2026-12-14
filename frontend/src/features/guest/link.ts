import type { LibraryItem, ShareRef } from "@/api";

/**
 * Someone else's share link opened in the app (docs/plan.md 26, SHR-24): the link's own server, its token, and how
 * this device asks it for things. Nothing of your own server goes with these requests (no token, key or headers):
 * plain fetch, the device's guest id in `X-Ametone-Guest` (`?g=` on audio, which an audio element sends without
 * headers), no cookies.
 */
export interface GuestLink {
  base: string;
  token: string;
}

const TOKEN = /^[A-Za-z0-9_-]{4,64}$/;

/** A share link inside some text (a shared message, a pasted address), or null. */
export function parseShareLink(text: string): GuestLink | null {
  const m = /https?:\/\/[^\s/?#]+\/share\/([^\s/?#]+)/i.exec(text || "");
  if (!m) return null;
  try {
    const u = new URL(m[0]);
    const token = decodeURIComponent(m[1]!);
    return TOKEN.test(token) ? { base: u.origin, token } : null;
  } catch {
    return null;
  }
}

/** The link's address as people share it. */
export const shareAddress = (l: GuestLink) => `${l.base}/share/${encodeURIComponent(l.token)}/`;

/** One key per link, for stores and routes. */
export const linkKey = (l: GuestLink) => `${l.base}|${l.token}`;

/** The route's part for a link: `#/library/link/<encoded address>`. */
export const linkParam = (l: GuestLink) => encodeURIComponent(shareAddress(l));

/** An address under the link: guestUrl(l, "/api/info"). */
export const guestUrl = (l: GuestLink, p: string) => `${l.base}/share/${encodeURIComponent(l.token)}${p}`;

const ID_KEY = "ametone.guest-id";

/** This device as a guest: made once, kept on the device. */
export function guestId(): string {
  let id = localStorage.getItem(ID_KEY);
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(12));
    id = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

/** fetch() against the link's server, as this device's guest. */
export function guestFetch(l: GuestLink, p: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("X-Ametone-Guest", guestId());
  return fetch(guestUrl(l, p), { ...init, headers, credentials: "omit" });
}

const enc = encodeURIComponent;

/** A link track's id on this device: far above any library's ids, one range per link, so it never matches your own
 *  tracks (offline copies, the playing row, play counts are all by id). */
export function localId(l: GuestLink, remote: number): number {
  let h = 2166136261;
  for (const c of linkKey(l)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return 1e12 + (h % 1_000_000) * 1_000_000 + (remote % 1_000_000);
}

/** The link's tracks as player items. */
export const asLinkTrack = (l: GuestLink, it: LibraryItem): LibraryItem => ({
  ...it, id: localId(l, it.id), share: { base: l.base, token: l.token, id: it.id }, favorite: false,
});

export const shareOf = (r: ShareRef): GuestLink => ({ base: r.base, token: r.token });

/** A link track's audio, cover and analysis addresses. */
export const linkAudioUrl = (r: ShareRef, version: string) =>
  `${guestUrl(shareOf(r), `/api/audio/${r.id}`)}?v=${enc(version)}&g=${enc(guestId())}`;
export const linkCoverUrl = (r: ShareRef, version: string, size?: number) =>
  `${guestUrl(shareOf(r), `/api/cover/${r.id}`)}?v=${enc(version)}${size ? `&s=${size}&f=1` : ""}`;
export const linkEnvelopePath = (r: ShareRef, version: string, spectrum: boolean) =>
  `/api/envelope/${r.id}?v=${enc(version)}${spectrum ? "&spectrum=1" : ""}`;

/** A made-up id of a link track (`localId`): none of your own library's. */
export const isLinkId = (id: number) => id >= 1e12;
