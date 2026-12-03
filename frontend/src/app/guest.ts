/**
 * Guest mode: the page opened from a share link, /share/<token>/ (backend routes/share.py; docs/next-round-design.md,
 * "Share links"). Everything it loads stays under that path: the track list, audio, covers, hearts, listens.
 */
const m = typeof location === "undefined" ? null : /^\/share\/([^/]+)\//.exec(location.pathname);

/** The share's token, or null outside guest mode. */
export const GUEST: string | null = m ? decodeURIComponent(m[1]!) : null;

/** A path under this share, e.g. guestPath("/api/info") -> "/share/<token>/api/info". */
export const guestPath = (p: string) => `/share/${encodeURIComponent(GUEST ?? "")}${p}`;
